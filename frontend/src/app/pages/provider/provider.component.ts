/**
  File: provider.component.ts
  Description: Provider dashboard page functionality
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import {
  Component,
  inject,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

// Connnects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-provider-page',
  standalone: true,
  imports: [RouterLink, CommonModule],
  templateUrl: './provider.component.html',
})
export class ProviderPageComponent implements OnInit {
  // Angular dependencies for page navigation and change detection
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  providerName = '';

  // Set the browser tab title for the service provider dashboard
  constructor() {
    inject(Title).setTitle('Service provider home');
  }

  // Retrieve authenticated user information and initialize the provider dashboard
  async ngOnInit(): Promise<void> {
    try {
      const response = await fetch('/api/auth/user', {
        credentials: 'include',
      });

      if (response.ok) {
        const user = await response.json();

        // Redirect customers to their own dashboard and stop provider initialization
        if (user.type === 'customer') {
          await this.router.navigate(['/customer']);
          return;
        }

        const firstName = user.firstN || '';
        const lastName = user.lastN || '';

        this.providerName =
          `${firstName} ${lastName}`.trim() ||
          user.username ||
          '';
      }
    } catch (error) {
      console.error('Error loading provider information:', error);
    } finally {
      this.cdr.detectChanges();
    }
  }
  // Log out and redirect  to the login page
  async logout(): Promise<void> {
    try {
      // Send an authenticated POST request to terminate the user's session
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Logout failed.');
      }
      // Redirect the user to the login page after successful logout
      await this.router.navigate(['/login']);

    } catch (error) {
      console.error('Error logging out:', error);
      window.alert('Unable to log out. Please try again.');
    }
  }

}
