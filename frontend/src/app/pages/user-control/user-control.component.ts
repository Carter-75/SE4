import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

interface ControlUser {
  _id: string;
  firstN: string;
  lastN: string;
  username: string;
  type: string;
  serviceType?: string[] | string;
  active: boolean;
}

@Component({
  selector: 'app-user-control-page',
  standalone: true,
  imports: [CommonModule, BackButtonComponent],
  templateUrl: './user-control.component.html',
  styleUrl: './user-control.component.css',
})

// Carter: I converted this page from Gandharv's standalone HTML into a real Angular page. Samantha later wired it to the live user data.
export class UserControlPageComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);

  users: ControlUser[] = [];
  searchText = '';
  category = 'all';
  statusMessage = '';
  errorMessage = '';
  isLoading = true;
  accountStatus = 'all';
  deletingUserId: string | null = null;
  selectedUser: ControlUser | null = null;
  deleteErrorMessage = '';

  constructor() {
    inject(Title).setTitle('Admin - User Control');
  }

  ngOnInit(): void {
    void this.loadUsers();
  }

  // Retrieve users from the backend
  async loadUsers(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = '';

    try {
      const response = await fetch('/api/auth/admin/users', {
        method: 'GET',
        credentials: 'include'
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || 'Unable to retrieve users.'
        );
      }

      this.users = result;

    } catch (error) {
      this.users = [];

      this.errorMessage =
        error instanceof Error
          ? error.message
          : 'Unable to retrieve users.';

    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
    }
  }

  // Combine the user's first and last names
  fullName(user: ControlUser): string {
    return `${user.firstN ?? ''} ${user.lastN ?? ''}`.trim();
  }

  // Retrieve all service categories for a provider
  private serviceCategories(user: ControlUser): string[] {
    const services = Array.isArray(user.serviceType)
      ? user.serviceType
      : user.serviceType
        ? [user.serviceType]
        : [];

    return services
      .map(service => service.trim().toLowerCase())
      .filter(service => service !== '');
  }

  // Create a display label for the user's account type
  userType(user: ControlUser): string {
    const type = user.type.trim().toLowerCase();

    if (type === 'customer') {
      return 'Customer';
    }

    if (type === 'provider') {
      const services = this.serviceCategories(user);

      if (services.length === 0) {
        return 'Provider';
      }

      const labels = services.map(service =>
        service.charAt(0).toUpperCase() + service.slice(1)
      );

      return `${labels.join(', ')} Provider`;
    }

    return user.type || 'User';
  }

  get filteredUsers(): ControlUser[] {
    const searchTerm = this.searchText.trim().toLowerCase();

    return this.users.filter(user => {
      const name = this.fullName(user).toLowerCase();
      const type = user.type.trim().toLowerCase();

      const matchesSearch = name.includes(searchTerm);

      const matchesCategory =
        this.category === 'all' ||
        (
          this.category === 'customers' &&
          type === 'customer'
        ) ||
        (
          type === 'provider' &&
          this.serviceCategories(user).includes(this.category)
        );

      const matchesStatus =
        this.accountStatus === 'all' ||
        (
          this.accountStatus === 'active' &&
          user.active === true
        ) ||
        (
          this.accountStatus === 'deleted' &&
          user.active === false
        );

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }

  onSearch(event: Event): void {
    this.searchText =
      (event.target as HTMLInputElement).value;
  }

  onFilter(event: Event): void {
    this.category =
      (event.target as HTMLSelectElement).value;
  }

  onStatusFilter(event: Event): void {
    this.accountStatus =
      (event.target as HTMLSelectElement).value;
  }

  viewDetails(user: ControlUser): void {
    this.selectedUser = user;
  }

  closeDetails(): void {
    this.selectedUser = null;
  }

  async deleteUser(user: ControlUser): Promise<void> {
    // Prevent duplicate requests and deletion of inactive accounts
    if (this.deletingUserId !== null || !user.active) {
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete ${this.fullName(user)}?\n\n` +
      'This action will:\n' +
      '- Deactivate the user account.\n' +
      '- Prevent the user from logging in.\n' +
      '- Sign the user out of existing sessions.\n' +
      '- Cancel or unbook upcoming appointments.\n\n' +
      'Historical appointments and account information ' +
      'will be preserved.'
    );

    if (!confirmed) {
      return;
    }

    this.deletingUserId = user._id;
    this.statusMessage = '';
    this.deleteErrorMessage = '';

    try {
      const response = await fetch(
        `/api/auth/admin/users/${user._id}`,
        {
          method: 'DELETE',
          credentials: 'include'
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || 'Unable to deactivate user.'
        );
      }

      // Update the account status locally
      user.active = false;

      // Display a summary of the deletion
      this.statusMessage =
        `${this.fullName(user)} was successfully deactivated. ` +
        `Appointments cancelled: ${result.cancelledAppointments ?? 0}. ` +
        `Appointments unbooked: ${result.unbookedAppointments ?? 0}.`;

    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to deactivate user.';

      this.deleteErrorMessage =
        `${message} Some changes may have been saved. ` +
        'Please verify the account and appointment status.';

      // Refresh the list in case the deletion partially succeeded
      await this.loadUsers();

      this.selectedUser = null;

    } finally {
      this.deletingUserId = null;
      this.cdr.markForCheck();
    }
  }
}
