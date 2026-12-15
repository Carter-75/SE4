/**
  File: user-control-component.ts
  Description: Admin user control page functionality
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

// Defines the structure of user account records used by the admin user control page
interface ControlUser {
  _id: string;
  firstN: string;
  lastN: string;
  username: string;
  type: string;
  serviceType?: string[] | string;
  active: boolean;
  email?: string;
  dob?: string;
  qualifications?: string;
}

// Connnects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-user-control-page',
  standalone: true,
  imports: [CommonModule, FormsModule, BackButtonComponent],
  templateUrl: './user-control.component.html',
  styleUrl: './user-control.component.css',
})

// Carter: I converted this page from Gandharv's standalone HTML into a real Angular page. Samantha later wired it to the live user data.
export class UserControlPageComponent implements OnInit {
  // Angular dependency for manually requesting change detection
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

  showCreate = false;
  creating = false;
  createStatus = '';
  createError = '';
  createForm = {
    username: '',
    email: '',
    password: '',
    firstN: '',
    lastN: '',
    dob: '',
    type: 'customer',
    serviceType: 'beauty',
    qualifications: ''
  };

  editingUser: ControlUser | null = null;
  savingEdit = false;
  editError = '';
  editForm = {
    firstN: '',
    lastN: '',
    dob: '',
    qualifications: '',
    serviceType: 'beauty'
  };
  // Set the browser tab title for the administrator user control page
  constructor() {
    inject(Title).setTitle('Admin - User Control');
  }

  // Retrieve user account records when the component initializes
  ngOnInit(): void {
    void this.loadUsers();
  }

  // Retrieve users from the backend
  async loadUsers(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = '';

    try {
      // Send an authenticated GET request to retrieve user accounts
      const response = await fetch('/api/auth/admin/users', {
        method: 'GET',
        credentials: 'include'
      });
      // Parse the user data returned by the backend
      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || 'Unable to retrieve users.'
        );
      }
      // Store the retrieved user records for display and filtering
      this.users = result;

    } catch (error) {
      // Clear user records if retrieval fails
      this.users = [];

      this.errorMessage =
        error instanceof Error
          ? error.message
          : 'Unable to retrieve users.';

    } finally {
      // Disable the loading state and mark the component for change detection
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
    // Return the original account type or a default user label
    return user.type || 'User';
  }

  // Retrieve user accounts that match the current search,
  // service category, and account status filters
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

  // Update the search text when the administrator enters a search query
  onSearch(event: Event): void {
    this.searchText =
      (event.target as HTMLInputElement).value;
  }

  // Update the selected account or service category filter
  onFilter(event: Event): void {
    this.category =
      (event.target as HTMLSelectElement).value;
  }

  // Update the selected active or deleted account status filter
  onStatusFilter(event: Event): void {
    this.accountStatus =
      (event.target as HTMLSelectElement).value;
  }

  // Select a user account to display its detailed information
  viewDetails(user: ControlUser): void {
    this.selectedUser = user;
  }

  // Clear the selected user to close the account details view
  closeDetails(): void {
    this.selectedUser = null;
  }

  // Toggle the visibility of the account creation form
  toggleCreate(): void {
    this.showCreate = !this.showCreate;
    this.createStatus = '';
    this.createError = '';
  }

  // Carter: The create form posts to my admin create endpoint. Any type, including admin.
  async createUser(): Promise<void> {
    if (this.creating) {
      return;
    }

    this.creating = true;
    this.createStatus = '';
    this.createError = '';

    try {
      const response = await fetch('/api/auth/admin/users', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.createForm)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to create the account.');
      }

      this.createStatus = `Account created for ${result.user.username}.`;
      this.createForm = {
        username: '',
        email: '',
        password: '',
        firstN: '',
        lastN: '',
        dob: '',
        type: 'customer',
        serviceType: 'beauty',
        qualifications: ''
      };
      this.showCreate = false;
      await this.loadUsers();

    } catch (error) {
      this.createError =
        error instanceof Error
          ? error.message
          : 'Unable to create the account.';
    } finally {
      this.creating = false;
      this.cdr.markForCheck();
    }
  }

  // Carter: Edit fills the form with the user's current info and saves through my admin edit endpoint.
  startEdit(user: ControlUser): void {
    this.editingUser = user;
    this.editError = '';
    const services = Array.isArray(user.serviceType)
      ? user.serviceType
      : user.serviceType
        ? [user.serviceType]
        : [];
    this.editForm = {
      firstN: user.firstN || '',
      lastN: user.lastN || '',
      dob: user.dob ? String(user.dob).slice(0, 10) : '',
      qualifications: user.qualifications || '',
      serviceType: services[0] || 'beauty'
    };
  }

  // Close the account editing form without submitting changes
  cancelEdit(): void {
    this.editingUser = null;
    this.editError = '';
  }

  // Submit updated account information for the selected user
  async saveEdit(): Promise<void> {
    // Prevent saving without a selected user or while another save is in progress
    if (!this.editingUser || this.savingEdit) {
      return;
    }

    // Enable the saving state and clear previous editing errors
    this.savingEdit = true;
    this.editError = '';

    try {
      // Construct the request body containing editable personal information
      const body: Record<string, unknown> = {
        firstN: this.editForm.firstN,
        lastN: this.editForm.lastN,
        dob: this.editForm.dob
      };

      // Include professional information only when editing a provider account
      if (this.editingUser.type === 'provider') {
        body['qualifications'] = this.editForm.qualifications;
        body['serviceType'] = [this.editForm.serviceType];
      }

      // Send an authenticated POST request to update the selected account
      const response = await fetch(
        `/api/auth/admin/users/${this.editingUser._id}/edit`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        }
      );

      // Parse the account update response
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to update the account.');
      }

      // Display a confirmation message after the account is updated
      this.statusMessage = `Account updated for ${result.user.username}.`;
      // Close the editing form and retrieve the updated user records
      this.editingUser = null;
      await this.loadUsers();

    } catch (error) {
      this.editError =
        error instanceof Error
          ? error.message
          : 'Unable to update the account.';
    } finally {
      this.savingEdit = false;
      this.cdr.markForCheck();
    }
  }

  // Request account deactivation and display the results of
  // associated appointment cancellations and unbookings
  async deleteUser(user: ControlUser): Promise<void> {
    // Prevent duplicate requests and deletion of inactive accounts
    if (this.deletingUserId !== null || !user.active) {
      return;
    }

    // Request administrator confirmation and explain the consequences
    // of deactivating the selected account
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

    // Stop the deactivation process if the administrator declines
    if (!confirmed) {
      return;
    }

    // Track the account being deactivated and clear previous feedback messages
    this.deletingUserId = user._id;
    this.statusMessage = '';
    this.deleteErrorMessage = '';

    try {
      // Send an authenticated DELETE request to deactivate the selected account
      const response = await fetch(
        `/api/auth/admin/users/${user._id}`,
        {
          method: 'DELETE',
          credentials: 'include'
        }
      );

      // Parse the account deactivation response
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
