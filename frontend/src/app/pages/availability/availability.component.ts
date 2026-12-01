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
  addTypeStatus = '';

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
      }
    } catch {
    }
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

  async addServiceType(event: SubmitEvent): Promise<void> {
    event.preventDefault();

    const form = event.currentTarget as HTMLFormElement;
    const formData = new FormData(form);
    const serviceType = String(formData.get('newServiceType') ?? '');

    if (!serviceType) {
      this.addTypeStatus = 'Choose a service type to add.';
      return;
    }

    try {
      const response = await fetch('/api/auth/service-types', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ serviceType }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Could not add service type.');
      }

      this.providerServiceTypes = Array.isArray(result.serviceType)
        ? result.serviceType
        : this.providerServiceTypes;
      this.addTypeStatus = result.message || 'Service type added.';
      form.reset();
    } catch (error: unknown) {
      this.addTypeStatus =
        error instanceof Error ? error.message : 'Could not add service type.';
    } finally {
      this.cdr.detectChanges();
    }
  }
}
