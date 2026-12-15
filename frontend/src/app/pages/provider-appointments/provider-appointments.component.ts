/**
  File: provider-appointments.component.ts
  Description: Provider view appointment page functionallity
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

// Defines the structure of appointment records returned by the backend
interface MineAppointment {
  _id: string;
  title: string;
  category: string;
  status: string;
  startTime: string;
  provider?: { _id: string } | null;
  user?: {
    firstN?: string;
    lastN?: string;
    username?: string;
    email?: string;
  } | null;
}
// Defines the formatted appointment data displayed on appointment cards
interface AppointmentCard {
  id: string;
  title: string;
  customerName: string;
  customerEmail: string;
  category: string;
  categoryLabel: string;
  dateLabel: string;
  timestamp: number;
  status: string;
  hidden: boolean;
}

// Connects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-provider-appointments-page',
  standalone: true,
  imports: [CommonModule, BackButtonComponent],
  templateUrl: './provider-appointments.component.html',
  styleUrl: './provider-appointments.component.css',
})

export class ProviderAppointmentsPageComponent implements OnInit {
  // Angular dependency for manually triggering change detection
  private cdr = inject(ChangeDetectorRef);

  timeZone = 'America/Chicago';
  // Stores formatted appointment records
  appointments: AppointmentCard[] = [];

  loading = true;
  loadError = '';
  statusMessage = '';

  searchText = '';
  sortOption = 'default';
  category = 'all';

  showHidden = false;

  // Set the browser tab title for the provider appointments page
  constructor() {
    inject(Title).setTitle('View Your Appointments');
  }

  // Retrieve the provider's appointments when the component initializes
  async ngOnInit(): Promise<void> {
    await this.loadAppointments();
  }

  // Retrieve the authenticated provider's appointments and format them for display
  async loadAppointments(): Promise<void> {
    this.loading = true;
    this.loadError = '';
    this.cdr.detectChanges();

    try {
      // Retrieve the authenticated user's information
      const userResponse = await fetch('/api/auth/user', {
        credentials: 'include',
      });

      if (!userResponse.ok) {
        throw new Error('Unable to load appointments');
      }

      const me = await userResponse.json();
      this.timeZone = me.timezone || 'America/Chicago';

      // Request appointments associated with the authenticated user
      const response = await fetch('/api/appointments/mine', {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Unable to load appointments');
      }

      // Parse the appointment records returned by the backend
      const data: MineAppointment[] = await response.json();

      // Retain only appointments associated with the signed-in user
      // as the provider, then convert them into appointment cards
      this.appointments = data
        .filter(
          (appointment) =>
            appointment.provider &&
            appointment.provider._id === me.id
        )
        .map((appointment) => this.toCard(appointment));

    } catch (error) {
      console.error(error);
      this.appointments = [];
      this.loadError = 'Could not load appointments.';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  // Convert a backend appointment record into a formatted appointment card
  private toCard(appointment: MineAppointment): AppointmentCard {
    const start = new Date(appointment.startTime);
    const customer = appointment.user;
    const customerName = customer
      ? [customer.firstN, customer.lastN].filter(Boolean).join(' ') ||
      customer.username ||
      'Customer'
      : appointment.status
        ? appointment.status[0].toUpperCase() + appointment.status.slice(1)
        : '';
    const category = (appointment.category || '').toLowerCase();
    const dateLabel =
      new Intl.DateTimeFormat('en-US', {
        timeZone: this.timeZone,
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(start) +
      ' • ' +
      new Intl.DateTimeFormat('en-US', {
        timeZone: this.timeZone,
        hour: 'numeric',
        minute: '2-digit',
      }).format(start);

    // Carter: The booked customer's email, from the fields I added to the backend /mine route.
    return {
      id: appointment._id,
      title: appointment.title || 'Appointment',
      customerName,
      customerEmail: customer?.email || '',
      category,
      categoryLabel: category
        ? category[0].toUpperCase() + category.slice(1)
        : '',
      dateLabel,
      timestamp: start.getTime(),
      status: appointment.status,
      // Carter: Same hide rule as the customer page. Over a day old hides it, Show hidden brings it back.
      hidden: start.getTime() < Date.now() - 24 * 60 * 60 * 1000,
    };
  }

  // Retrieve visible appointments with future start times
  // and sort them according to the selected sorting option
  get upcoming(): AppointmentCard[] {
    return this.sortCards(
      this.visible().filter((appointment) => appointment.timestamp > Date.now()),
      'upcoming'
    );
  }
  // Retrieve visible appointments whose start times have been reached
  // and sort them according to the selected sorting option
  get past(): AppointmentCard[] {
    return this.sortCards(
      this.visible().filter(
        (appointment) => appointment.timestamp <= Date.now()
      ),
      'past'
    );
  }

  // Filter appointment cards by service category and search text
  private filtered(): AppointmentCard[] {
    const search = this.searchText.trim().toLowerCase();

    return this.appointments.filter((appointment) => {
      // Check whether the appointment matches the selected service category
      const matchesCategory =
        this.category === 'all' || appointment.category === this.category;
      // Combine searchable appointment information into a lowercase string
      const text = [
        appointment.title,
        appointment.customerName,
        appointment.categoryLabel,
      ]
        .join(' ')
        .toLowerCase();

      return matchesCategory && text.includes(search);
    });
  }

  // Retrieve filtered appointments and exclude hidden appointments
  // unless the user has enabled Show Hidden
  private visible(): AppointmentCard[] {
    const list = this.filtered();

    return this.showHidden
      ? list
      : list.filter((appointment) => !appointment.hidden);
  }

  // Count hidden appointments that match the current search and category filters
  get hiddenCount(): number {
    return this.filtered().filter((appointment) => appointment.hidden).length;
  }

  // Toggle whether hidden appointments are included in the displayed results
  toggleHidden(): void {
    this.showHidden = !this.showHidden;
  }

  // Sort appointment cards according to the selected sorting option
  // or the default ordering for upcoming and past appointments
  private sortCards(
    list: AppointmentCard[],
    section: string
  ): AppointmentCard[] {
    // Create a copy to avoid modifying the original appointment array
    const sorted = [...list];

    sorted.sort((a, b) => {
      // Sort appointment titles alphabetically from A to Z
      if (this.sortOption === 'az') {
        return a.title.localeCompare(b.title);
      }
      // Sort appointment titles alphabetically from Z to A
      if (this.sortOption === 'za') {
        return b.title.localeCompare(a.title);
      }
      // Sort appointments from latest to earliest start time
      if (this.sortOption === 'newest') {
        return b.timestamp - a.timestamp;
      }
      // Sort appointments from earliest to latest start time
      if (this.sortOption === 'oldest') {
        return a.timestamp - b.timestamp;
      }

      // Default ordering: upcoming appointments appear earliest first,
      // while past appointments appear most recent first
      return section === 'upcoming'
        ? a.timestamp - b.timestamp
        : b.timestamp - a.timestamp;
    });

    return sorted;
  }
  // Update the search text when the user enters a search query
  onSearch(event: Event): void {
    this.searchText = (event.target as HTMLInputElement).value;
  }
  // Update the selected appointment sorting option
  onSort(event: Event): void {
    this.sortOption = (event.target as HTMLSelectElement).value;
  }
  // Update the selected service category filter
  onCategory(value: string): void {
    this.category = value;
  }

  // Cancel the selected appointment after receiving user confirmation
  async cancel(appointment: AppointmentCard): Promise<void> {
    // Request confirmation to prevent accidental appointment cancellations
    if (!confirm('Are you sure you want to cancel this appointment?')) {
      return;
    }

    // Clear previous status messages and refresh the component
    this.statusMessage = '';
    this.cdr.detectChanges();

    try {
      // Send an authenticated POST request to cancel the selected appointment
      const response = await fetch(
        `/api/appointments/${encodeURIComponent(appointment.id)}/cancel`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );

      if (!response.ok) {
        const data = await response.json().catch(() => null);

        this.statusMessage =
          data?.message || 'Unable to cancel the appointment. Please try again.';

        this.cdr.detectChanges();

        // Display the error in a popup
        window.alert(this.statusMessage);

        return;
      }

      // Reload appointment records to reflect the successful cancellation
      await this.loadAppointments();
    } catch (error) {
      console.error(error);

      this.statusMessage =
        'Unable to cancel the appointment. Please try again.';

      this.cdr.detectChanges();

      window.alert(this.statusMessage);
    }
  }
}