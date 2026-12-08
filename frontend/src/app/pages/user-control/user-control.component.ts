import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

interface ControlUser {
  userId?: string | number | null;
  name?: string;
  role?: string;
  serviceCategory?: string;
}

@Component({
  selector: 'app-user-control-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './user-control.component.html',
  styleUrl: './user-control.component.css',
})
export class UserControlPageComponent {
  users: ControlUser[] = [];
  searchText = '';
  category = 'all';
  statusMessage = '';

  constructor() {
    inject(Title).setTitle('Admin - User Control');
  }

  private categoryOf(user: ControlUser): string {
    const role = String(user.role ?? '').trim().toLowerCase();
    const service = String(user.serviceCategory ?? '').trim().toLowerCase();

    if (role === 'customer') {
      return 'customers';
    }

    if (role === 'provider') {
      return service;
    }

    return role;
  }

  userType(user: ControlUser): string {
    const category = this.categoryOf(user);

    switch (category) {
      case 'customers':
        return 'Customer';
      case 'medical':
        return 'Medical Provider';
      case 'fitness':
        return 'Fitness Provider';
      case 'beauty':
        return 'Beauty Provider';
      default:
        return user.role || 'User';
    }
  }

  get filteredUsers(): ControlUser[] {
    const searchTerm = this.searchText.trim().toLowerCase();

    return this.users.filter((user) => {
      const name = String(user.name ?? '').toLowerCase();
      const matchesSearch = name.includes(searchTerm);
      const matchesCategory =
        this.category === 'all' || this.categoryOf(user) === this.category;

      return matchesSearch && matchesCategory;
    });
  }

  onSearch(event: Event): void {
    this.searchText = (event.target as HTMLInputElement).value;
  }

  onFilter(event: Event): void {
    this.category = (event.target as HTMLSelectElement).value;
  }

  deleteUser(user: ControlUser): void {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${user.name}?`
    );

    if (!confirmed) {
      return;
    }

    this.statusMessage = 'User deletion is not connected to the database yet.';
  }
}
