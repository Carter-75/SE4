/**
  File: appointments.component.ts
  Description: View Appointments page functionality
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
  // Appointment info
  _id: string;
  title: string;
  category: string;
  status: string;
  startTime: string;
  // User who booked appointment
  user?: { _id: string } | null;
  // Provider who created appointment
  provider?: {
    firstN?: string;
    lastN?: string;
    username?: string;
  } | null;
}

// Defines the processed appointment data displayed on appointment cards
interface AppointmentCard {
  // General appointment info
  id: string;
  title: string;
  providerName: string;
  // Service category
  category: string;
  categoryLabel: string;
  // Formatted appointment date and time
  dateLabel: string;
  // Numeric start time used for sorting and date comparisons
  timestamp: number;
  // Indicated whether appointment is hidden by default
  hidden: boolean;
}

// Connects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-appointments-page',
  standalone: true,
  imports: [CommonModule, BackButtonComponent],
  templateUrl: './appointments.component.html',
})

export class AppointmentsPageComponent implements OnInit {
  // Angular dependency for manually refreshing the component view
  private cdr = inject(ChangeDetectorRef);
  // Default timezone used until user's preference is loaded
  timeZone = 'America/Chicago';
  // Appointment records retrieved from backend
  appointments: AppointmentCard[] = [];
  // Loading, error, and operation feedback states
  loading = true;
  loadError = '';
  statusMessage = '';
  //Appointment search, sorting and category filter criteria
  searchText = '';
  sortOption = 'default';
  category = 'all';
  // Controls whether older hidden appointments are displayed
  showHidden = false;

  // Set the browser tab title
  constructor() {
    inject(Title).setTitle('My Appointments');
  }

  // Retrieve the user's appointments when the component initializes
  async ngOnInit(): Promise<void> {
    await this.loadAppointments();
  }

  // Retrieve appointments booked by the user
  async loadAppointments(): Promise<void> {
    // Enable the loading state and clear previous errors
    this.loading = true;
    this.loadError = '';
    this.cdr.detectChanges();

    try {
      // Retrieve the user's info
      const userResponse = await fetch('/api/auth/user', {
        credentials: 'include',
      });
      // Handle unsuccessful requests
      if (!userResponse.ok) {
        throw new Error('Unable to load appointments');
      }

      const me = await userResponse.json();
      // Use preferred timezone or default
      this.timeZone = me.timezone || 'America/Chicago';

      // Request appointment records
      const response = await fetch('/api/appointments/mine', {
        credentials: 'include',
      });

      // Handle unsuccessful requests
      if (!response.ok) {
        throw new Error('Unable to load appointments');
      }

      const data: MineAppointment[] = await response.json();

      // Include only non-cancelled appointments booked by current user
      // and convert into display card
      this.appointments = data
        .filter(
          (appointment) =>
            appointment.user &&
            appointment.user._id === me.id &&
            appointment.status !== 'cancelled'
        )
        .map((appointment) => this.toCard(appointment));
    } catch (error) {
      console.error(error);
      this.appointments = [];
      this.loadError = 'Could not load appointments.';
    } finally {
      // Disable the loading state and refresh the component
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  // Convert an appointment record into a formatted appointment card
  private toCard(appointment: MineAppointment): AppointmentCard {
    // Convert the appointment start timestamp into a Date object
    const start = new Date(appointment.startTime);
    // Retrieve service provider info
    const provider = appointment.provider;
    const providerName = provider
      ? [provider.firstN, provider.lastN].filter(Boolean).join(' ') ||
      provider.username ||
      ''
      : '';
    const category = (appointment.category || '').toLowerCase();
    // Format the appointment date using preferred timezone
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

    // Construct the appointment card using the formatted appointment info
    return {
      id: appointment._id,
      title: appointment.title || 'Appointment',
      providerName,
      category,
      categoryLabel: category
        ? category[0].toUpperCase() + category.slice(1)
        : '',
      dateLabel,
      timestamp: start.getTime(),
      // Carter: Appointments over a day old are hidden, not deleted. The Show hidden button brings them back.
      hidden: start.getTime() < Date.now() - 24 * 60 * 60 * 1000,
    };
  }

  // Return visible appointments using the selected sorting option
  get upcoming(): AppointmentCard[] {
    // Include appointments with start times later than the current time
    return this.sortCards(
      this.visible().filter((appointment) => appointment.timestamp > Date.now()),
      'upcoming'
    );
  }

  // Return visible past appointments using the selected sorting option
  get past(): AppointmentCard[] {
    // Include appointments that have already reached their start time
    return this.sortCards(
      this.visible().filter(
        (appointment) => appointment.timestamp <= Date.now()
      ),
      'past'
    );
  }

  // Return appointments matchign the selected category and search criteria
  private filtered(): AppointmentCard[] {
    const search = this.searchText.trim().toLowerCase();

    return this.appointments.filter((appointment) => {
      const matchesCategory =
        this.category === 'all' || appointment.category === this.category;
      const text = [
        appointment.title,
        appointment.providerName,
        appointment.categoryLabel,
      ]
        .join(' ')
        .toLowerCase();

      return matchesCategory && text.includes(search);
    });
  }

  // Return filtered appointments according to the current visibility setting
  private visible(): AppointmentCard[] {
    // Apply the search and category filters before checking visibility 
    const list = this.filtered();
    // Include hidden appointments only when the user enables Show hidden
    return this.showHidden
      ? list
      : list.filter((appointment) => !appointment.hidden);
  }

  // Count hidden appointments that match the current search and category filters
  get hiddenCount(): number {
    return this.filtered().filter((appointment) => appointment.hidden).length;
  }

  // Toggle whether older hidden appointments are included in displayed results
  toggleHidden(): void {
    this.showHidden = !this.showHidden;
  }

  // Sort appointment cards according to the selected option and appointment selection
  private sortCards(
    list: AppointmentCard[],
    section: string
  ): AppointmentCard[] {
    // Create a copy to avoid modifying the original appointment array
    const sorted = [...list];

    sorted.sort((a, b) => {
      // Sort appointment titles alphabetically
      if (this.sortOption === 'az') {
        return a.title.localeCompare(b.title);
      }

      // Sort appointment titles from Z to A
      if (this.sortOption === 'za') {
        return b.title.localeCompare(a.title);
      }

      // Sort appointments from the latest to the earliest start time
      if (this.sortOption === 'newest') {
        return b.timestamp - a.timestamp;
      }

      // Sort appointments from the earliest to the latest start time
      if (this.sortOption === 'oldest') {
        return a.timestamp - b.timestamp;
      }

      // Default to the soonest upcoming appointments first
      // and the most recent past appointments first
      return section === 'upcoming'
        ? a.timestamp - b.timestamp
        : b.timestamp - a.timestamp;
    });

    return sorted;
  }

  // Update the appointment search text when the user changes the search input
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

  // Remove the selected appointment booking after recieving user confirmation
  async unbook(appointment: AppointmentCard): Promise<void> {
    if (!confirm('Are you sure you want to unbook this appointment?')) {
      return;
    }
    // Clear previous operation feedback and refresh the component
    this.statusMessage = '';
    this.cdr.detectChanges();

    try {
      // Send a request to remove the selected appointment booking
      const response = await fetch(
        `/api/appointments/${encodeURIComponent(appointment.id)}/unbook`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );

      if (!response.ok) {
        throw new Error('Unbook failed');
      }
      // Reload appointment records to reflect removed booking
      await this.loadAppointments();
    } catch (error) {
      console.error(error);
      this.statusMessage =
        'Unable to unbook the appointment. Please try again.';
      this.cdr.detectChanges();
    }
  }
}
