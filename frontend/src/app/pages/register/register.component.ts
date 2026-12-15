/**
  File: register.component.ts
  Description: Registration page functionality
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

// Connnects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-register-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './register.component.html',
})
export class RegisterPageComponent {
  // Angular dependencies for page navigation and change detection
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  accountType = 'customer';
  isLoading = false;
  statusMessage = '';
  today = '';

  // Initialize the page title and current date for registration validation
  constructor() {
    inject(Title).setTitle('Register');

    const now = new Date();

    this.today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
  }

  // Update the selected account type when the registration dropdown changes
  onAccountTypeChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.accountType = select.value;
  }

  // Validate registration information, submit an account creation request,
  // and redirect the user to the appropriate dashboard
  async register(event: SubmitEvent): Promise<void> {
    event.preventDefault();

    // Retrieve the submitted registration form and collect its input values
    const form = event.currentTarget as HTMLFormElement;
    const formData = new FormData(form);

    // Extract required registration fields and remove unnecessary whitespace
    const firstN = String(formData.get('firstN') ?? '').trim();
    const lastN = String(formData.get('lastN') ?? '').trim();
    const dob = String(formData.get('dob') ?? '').trim();
    const email = String(formData.get('email') ?? '').trim();
    const username = String(formData.get('username') ?? '').trim();
    // Preserve the password exactly as entered, including whitespace
    const password = String(formData.get('password') ?? '');
    const type = this.accountType;

    // Retrieve additional registration information required for service providers
    const serviceType = String(
      formData.get('serviceType') ?? ''
    ).trim();

    const qualifications = String(
      formData.get('qualifications') ?? ''
    ).trim();

    // Ensure all required account registration fields have been completed
    if (
      !firstN ||
      !lastN ||
      !email ||
      !username ||
      !password ||
      !dob
    ) {
      this.statusMessage = 'Please complete all required fields.';
      return;
    }

    // Ensure the date of birth follows the YYYY-MM-DD format
    // and is not later than the current date
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
      dob > this.today
    ) {
      this.statusMessage = 'Please enter a valid date of birth.';
      return;
    }

    const [year, month, day] = dob.split('-').map(Number);
    const dobDate = new Date(year, month - 1, day);

    // Verify that JavaScript has not adjusted an invalid calendar date
    // by comparing the resulting date with the original input values
    if (
      dobDate.getFullYear() !== year ||
      dobDate.getMonth() !== month - 1 ||
      dobDate.getDate() !== day
    ) {
      this.statusMessage = 'Please enter a valid date of birth.';
      return;
    }



    // Carter: The 8 character rule, checked here so the message shows right away. The backend checks it too.
    if (password.length < 8) {
      this.statusMessage = 'Password must be at least 8 characters.';
      return;
    }

    // Require service type and qualifications when registering
    // a service provider accoun
    if (
      type === 'provider' &&
      (!serviceType || !qualifications)
    ) {
      this.statusMessage =
        'Please enter your service type and qualifications.';
      return;
    }

    this.isLoading = true;
    this.statusMessage = 'Creating your account...';

    try {
      // Send a POST request to create a new user account
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        // Specify that the registration data is being sent as JSON
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        // Include account information and provider-specific registration fields
        body: JSON.stringify({
          firstN,
          lastN,
          email,
          username,
          password,
          dob: String(formData.get('dob') ?? '').trim(),
          type,
          serviceType,
          qualifications,
        }),
      });

      // Parse the registration response returned by the backend
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Registration failed.');
      }
      // Display a confirmation message after successful account creation
      this.statusMessage = 'Registration successful!';

      // Redirect the newly registered user to the dashboard
      // associated with the account type returned by the backend
      if (result.type === 'customer') {
        await this.router.navigate(['/customer']);
      } else if (result.type === 'provider') {
        await this.router.navigate(['/provider']);
      } else {
        this.statusMessage =
          'Your account was created, but its account type was not recognized.';
      }
    } catch (error: unknown) {
      this.statusMessage =
        error instanceof Error
          ? error.message
          : 'Unable to connect to the server. Please try again.';
    } finally {
      this.isLoading = false;
      this.cdr.detectChanges();
    }
  }
}