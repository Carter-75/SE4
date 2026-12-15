/**
  File: availaability.component.ts
  Description: Provider set appointment page functionality
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

// Connects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-availability-page',
  standalone: true,
  imports: [BackButtonComponent],
  templateUrl: './availability.component.html',
})

export class AvailabilityPageComponent implements OnInit {
  // Angular dependencies for page navigation and change detection
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  //Appointment slot creation feedback and error state
  slotStatus = '';
  slotError = false;

  // Current local date used by availability page
  today = '';

  // Available service categories for current or selected provider
  providerServiceTypes: string[] = [];
  isAdmin = false;
  // Stores active service provider info 
  providers: {
    _id: string;
    firstN: string;
    lastN: string;
    username: string;
    serviceType?: string[] | string;
  }[] = [];

  // Initialize the broswer tab and title and current date 
  constructor() {
    inject(Title).setTitle('Set availability');

    const now = new Date();

    this.today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
  }

  // Initialize availability settings based on user account type
  async ngOnInit(): Promise<void> {
    try {
      const response = await fetch('/api/auth/user', {
        credentials: 'include',
      });

      if (response.ok) {
        const user = await response.json();

        // Redirect custoemrs because they cannot create appointments
        if (user.type === 'customer') {
          await this.router.navigate(['/customer']);
        }
        // Initialize the available service categories for current provider
        if (user.type === 'provider') {
          const types = Array.isArray(user.serviceType)
            ? user.serviceType
            : [user.serviceType];
          this.providerServiceTypes = types.filter(
            (type: unknown) => typeof type === 'string' && type
          );
          this.cdr.detectChanges();
        }
        // Enable admin functionality and retrieve available service providers
        if (user.type === 'admin') {
          this.isAdmin = true;
          await this.loadProviders();
          this.cdr.detectChanges();
        }
      }
    } catch {
    }
  }

  // Carter: Admins pick a provider here and the service types follow that provider. The slot is created for the provider, not the admin.
  async loadProviders(): Promise<void> {
    try {
      // Retrieve user records from the administrator user management endpoint
      const response = await fetch('/api/auth/admin/users', {
        credentials: 'include',
      });

      // Stop if request unsuccessful
      if (!response.ok) {
        return;
      }

      const users = await response.json();
      // Verify that response is array and retain only active providers
      this.providers = (Array.isArray(users) ? users : []).filter(
        (user: { type?: string; active?: boolean }) =>
          user.type === 'provider' && user.active === true
      );
    } catch {
    }
  }

  // Update available categories when an admin selects a provider
  onProviderChange(event: Event): void {
    const providerId = (event.target as HTMLSelectElement).value;
    const provider = this.providers.find(p => p._id === providerId);
    const types = Array.isArray(provider?.serviceType)
      ? provider.serviceType
      : provider?.serviceType
        ? [provider.serviceType]
        : [];
    // Remove missing or empty service type values
    this.providerServiceTypes = types.filter(
      (type: unknown) => typeof type === 'string' && type
    );
    this.cdr.detectChanges();
  }

  // Validate and submit a new appointment availability slot to the backend
  async createSlot(event: SubmitEvent): Promise<void> {
    // Prevent the browser's default form submission and page reload
    event.preventDefault();

    // Retrieve the submitted form and collect its input values
    const form = event.currentTarget as HTMLFormElement;
    const formData = new FormData(form);

    const serviceType = String(formData.get('serviceType') ?? '');
    const appointmentTitle = String(
      formData.get('appointmentTitle') ?? ''
    ).trim();
    const date = String(formData.get('date') ?? '');
    const startTime = String(formData.get('startTime') ?? '');
    const endTime = String(formData.get('endTime') ?? '');

    if (!serviceType || !appointmentTitle || !date || !startTime || !endTime) {
      this.slotStatus = 'Please fill in all required fields.';
      return;
    }
    if (endTime <= startTime) {
      this.slotStatus = 'End time must be later than start time.';
      return;
    }
    // Clear the previous error state and display appointment creation progress
    this.slotError = false;
    this.slotStatus = 'Creating appointment slot...';

    try {
      // Send a POST request to create a new appointment slot
      const response = await fetch('/api/appointments/slots', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          serviceType: formData.get('serviceType'),
          appointmentTitle: formData.get('appointmentTitle'),
          date: formData.get('date'),
          startTime: formData.get('startTime'),
          endTime: formData.get('endTime'),
          description: formData.get('description'),
          providerId: this.isAdmin ? formData.get('providerId') : undefined,
        }),
      });

      // Parse the backend response
      const result = await response.json();
      // Handle unsuccessful appointment creation requests
      if (!response.ok) {
        throw new Error(result.message || 'Could not create appointment slot.');
        this.slotError = true;
      }

      this.slotStatus = result.message || 'Appointment slot created successfully!';
      this.slotError = false;
      form.reset();
    } catch (error: unknown) {
      this.slotStatus =
        error instanceof Error
          ? error.message
          : 'Could not create appointment slot.';
      this.slotError = true;
    } finally {
      this.cdr.detectChanges();
    }
  }
}
