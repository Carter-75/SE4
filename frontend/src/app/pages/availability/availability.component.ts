/*
 * @file Adds functionality to the Set Availability page.
 * @author Samantha Gooden and Carter Moyer
 * Date last modified: 12/15/2026
 */

import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

@Component({
  selector: 'app-availability-page',
  standalone: true,
  imports: [BackButtonComponent],
  templateUrl: './availability.component.html',
})

export class AvailabilityPageComponent implements OnInit {
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  slotStatus = '';
  slotError = false;
  today = '';
  providerServiceTypes: string[] = [];
  isAdmin = false;
  providers: {
    _id: string;
    firstN: string;
    lastN: string;
    username: string;
    serviceType?: string[] | string;
  }[] = [];

  constructor() {
    inject(Title).setTitle('Set availability');

    const now = new Date();

    this.today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
  }

  async ngOnInit(): Promise<void> {
    try {
      const response = await fetch('/api/auth/user', {
        credentials: 'include',
      });

      if (response.ok) {
        const user = await response.json();

        if (user.type === 'customer') {
          await this.router.navigate(['/customer']);
        }
        if (user.type === 'provider') {
          const types = Array.isArray(user.serviceType)
            ? user.serviceType
            : [user.serviceType];
          this.providerServiceTypes = types.filter(
            (type: unknown) => typeof type === 'string' && type
          );
          this.cdr.detectChanges();
        }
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
      const response = await fetch('/api/auth/admin/users', {
        credentials: 'include',
      });

      if (!response.ok) {
        return;
      }

      const users = await response.json();

      this.providers = (Array.isArray(users) ? users : []).filter(
        (user: { type?: string; active?: boolean }) =>
          user.type === 'provider' && user.active === true
      );
    } catch {
    }
  }

  onProviderChange(event: Event): void {
    const providerId = (event.target as HTMLSelectElement).value;
    const provider = this.providers.find(p => p._id === providerId);
    const types = Array.isArray(provider?.serviceType)
      ? provider.serviceType
      : provider?.serviceType
        ? [provider.serviceType]
        : [];
    this.providerServiceTypes = types.filter(
      (type: unknown) => typeof type === 'string' && type
    );
    this.cdr.detectChanges();
  }

  async createSlot(event: SubmitEvent): Promise<void> {
    event.preventDefault();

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

    this.slotError = false;
    this.slotStatus = 'Creating appointment slot...';

    try {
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

      const result = await response.json();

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
