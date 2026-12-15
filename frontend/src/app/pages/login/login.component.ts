/**
  File: login.component.ts
  Description: Login page functionality
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

// Connnects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './login.component.html',
})
export class LoginPageComponent {
  // Angular dependencies for page navigation and change detection
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  // Login request progress and user feedback
  isLoading = false;
  statusMessage = '';

  // Set the browser tab title for the login pag
  constructor() {
    inject(Title).setTitle('Login');
  }

  // Authenticate the user, handle existing sessions, and redirect
  // the user to the appropriate dashboard based on their account type
  async login(event: SubmitEvent): Promise<void> {
    event.preventDefault();

    const form = event.currentTarget as HTMLFormElement;
    const formData = new FormData(form);

    const username = String(formData.get('username') ?? '').trim();
    const password = String(formData.get('password') ?? '');

    // Ensure both the username and password have been entered
    if (!username || !password) {
      this.statusMessage = 'Please enter your username and password.';
      return;
    }

    if (this.isLoading) {
      return;
    }

    this.isLoading = true;
    this.statusMessage = 'Logging in...';

    try {
      // Initially attempt login without terminating any existing sessions.
      let forceLogin = false;

      // Allow the login request to be retried if the user approves
      // terminating an existing authenticated session
      while (true) {
        // Send a POST request to authenticate the user's credentials
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          // Specify that the request body contains JSON data
          headers: {
            'Content-Type': 'application/json'
          },
          credentials: 'include',
          // Send the login credentials and forced login preference
          body: JSON.stringify({
            username,
            password,
            forceLogin
          })
        });

        // Parse the backend response, using an empty object if JSON parsing fails
        const result = await response.json().catch(() => ({}));

        if (
          response.status === 409 &&
          result.code === 'SESSION_EXISTS'
        ) {
          // Ask the user whether to terminate the existing session
          // and continue logging in on the current device
          const confirmed = window.confirm(
            'This account is already logged in on another device.\n\n' +
            'Would you like to sign out of the other device and log in here?'
          );

          if (!confirmed) {
            this.statusMessage = 'Login cancelled.';
            return;
          }

          forceLogin = true;
          continue;
        }

        if (!response.ok) {
          const knownStatus = [400, 401, 403, 409].includes(response.status);

          throw new Error(
            knownStatus && result.message
              ? result.message
              : 'Unable to connect to the server. Please try again.'
          );
        }

        // Redirect authenticated users to the dashboard associated with their account type
        if (result.type === 'customer') {
          await this.router.navigate(['/customer']);
        } else if (result.type === 'provider') {
          await this.router.navigate(['/provider']);
        } else if (result.type === 'admin') {
          await this.router.navigate(['/admin']);
        } else {
          this.statusMessage =
            'Login successful, but this account type is not recognized.';
        }

        break;
      }

    } catch (error: unknown) {
      console.error('Login error:', error);

      this.statusMessage =
        error instanceof TypeError
          ? 'Unable to connect to the server. Please try again.'
          : error instanceof Error
            ? error.message
            : 'Unable to connect to the server. Please try again.';

    } finally {
      this.isLoading = false;
      this.cdr.detectChanges();
    }
  }

}
