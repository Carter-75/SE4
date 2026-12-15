/**
  File: customer.component.ts
  Description: Customer dashboard page functionality
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';

// Connects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-customer-page',
  standalone: true,
  imports: [RouterLink, CommonModule],
  templateUrl: './customer.component.html',
})
export class CustomerPageComponent implements OnInit {
  // Angular dependencies for change detection and page navigation
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);

  customerName = '';

  // Set the browser tab title for the customer dashboard
  constructor() {
    inject(Title).setTitle('Customer home');
  }

  // Retrieve the authenticated customer's information when the dashboard initializes
  async ngOnInit(): Promise<void> {
    try {
      const response = await fetch('/api/auth/user', {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Unable to retrieve customer information.');
      }
      // Parse the authenticated user's information from the JSON response
      const user = await response.json();

      const firstName = user.firstN || '';
      const lastName = user.lastN || '';

      this.customerName =
        `${firstName} ${lastName}`.trim() ||
        user.username ||
        '';

    } catch (error) {
      console.error('Error loading customer name:', error);
    } finally {
      this.cdr.detectChanges();
    }
  }
  // Log out and redirect to the login page
  async logout(): Promise<void> {
    try {
      // Send a POST request to terminate the user's session
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Logout failed.');
      }

      await this.router.navigate(['/login']);

    } catch (error) {
      console.error('Error logging out:', error);
      window.alert('Unable to log out. Please try again.');
    }
  }

}
