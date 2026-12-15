/**
  File: booking.component.ts
  Description: Book appointment page functionality
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

// Defines the structure of available appointment slots returned by backend
interface AppointmentSlot {
  _id: string;
  title?: string;
  description?: string;
  startTime: string;
  endTime: string;
  category: string;
  provider?: {
    firstN?: string;
    lastN?: string;
    serviceType?: string;
    username?: string;
  };
}

// Defines the information used to represent each day in the availability calendar
interface CalendarDay {
  day: number;
  dateKey: string;
  hasAvailability: boolean;
}

// Connects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-booking-page',
  standalone: true,
  imports: [CommonModule, RouterLink, BackButtonComponent],
  templateUrl: './booking.component.html',
})
export class BookingPageComponent implements OnInit {
  // Angular dependencies for page navigation and change detection
  private title = inject(Title);
  private cdr = inject(ChangeDetectorRef);

  // Available appointment records and filtered appointment results
  allSlots: AppointmentSlot[] = [];
  filteredSlots: AppointmentSlot[] = [];

  isLoadingAppointments = false;
  // Current service, month, date, appointment, and provider search selections
  selectedService = '';
  selectedMonth = '';
  selectedDate = '';
  selectedSlotId = '';
  providerSearch = '';

  selectedSlot: AppointmentSlot | null = null;

  calendarDays: CalendarDay[] = [];
  calendarBlanks: number[] = [];

  // Appointment booking progress, feedback, and confirmation information
  isBooking = false;
  bookingStatus = '';
  bookingError = false;
  bookingSummary = '';
  timeZone = 'America/Chicago';

  // Set the browser tab title for the appointment booking page
  constructor() {
    this.title.setTitle('Book an appointment');
  }

  // Initialize the booking page and retrieve appointment availability
  ngOnInit(): void {
    const now = new Date();
    // Initialize the calendar to the current month in YYYY-MM format
    this.selectedMonth =
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    this.loadTimeZone();
    // Retrieve available appointment slots from the backend
    this.loadAppointments();
  }

  // Retrieve the authenticated user's preferred timezone
  private async loadTimeZone(): Promise<void> {
    try {
      const response = await fetch('/api/auth/user', {
        credentials: 'include',
      });

      if (response.ok) {
        const user = await response.json();
        this.timeZone = user.timezone || 'America/Chicago';
        this.cdr.detectChanges();
      }
    } catch {
    }
  }
  // Retrieve available appointment slots and update the calendar and appointment list
  async loadAppointments(): Promise<void> {
    // Enable the loading state and clear previous feedback
    this.isLoadingAppointments = true;
    this.bookingStatus = '';

    try {
      // Request available appointment slots
      const response = await fetch('/api/appointments/available', {
        credentials: 'include',
        cache: 'no-store',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Could not load appointments.');
      }

      if (!Array.isArray(result)) {
        throw new Error('The server returned an unexpected appointment response.');
      }

      // Store the retrieved appointment slots
      this.allSlots = result;
      // Rebuild the calendar and update the filtered appointment list
      this.updateCalendar();
      this.updateFilteredSlots();

    } catch (error: unknown) {
      // Clear appointment data and refresh the calendar if retrieval fails
      this.allSlots = [];
      this.updateCalendar();
      this.updateFilteredSlots();

      this.bookingStatus =
        error instanceof Error
          ? error.message
          : 'Unable to load available appointments.';
    } finally {
      this.isLoadingAppointments = false;
      this.cdr.detectChanges();
    }
  }

  // Update the selected service category and reset previous appointment selections
  onServiceChange(service: string): void {
    // Store the newly selected service category
    this.selectedService = service;
    // Clear selections and feedback associated with the previous service
    this.selectedDate = '';
    this.selectedSlotId = '';
    this.selectedSlot = null;
    this.bookingSummary = '';
    this.bookingStatus = '';

    // Rebuild the calendar and appointment list for the selected service
    this.updateCalendar();
    this.updateFilteredSlots();
  }

  // Update the availability calendar when the user selects a different month
  onMonthChange(event: Event): void {
    // Retrieve the selected month from the HTML input
    const input = event.target as HTMLInputElement;
    // Ignore empty month selections
    if (!input.value) {
      return;
    }
    // Store the selected month
    this.selectedMonth = input.value;
    // Clear appointment selections associated with the previous month
    this.selectedDate = '';
    this.selectedSlotId = '';
    this.selectedSlot = null;
    this.bookingSummary = '';

    // Rebuild the calendar and filtered appointment list
    this.updateCalendar();
    this.updateFilteredSlots();
  }

  // Generate the availability calendar for the selected service and month
  updateCalendar(): void {
    // Clear previously generated calendar days and empty cells
    this.calendarDays = [];
    this.calendarBlanks = [];

    if (!this.selectedService || !this.selectedMonth) {
      return;
    }

    // Extract the numeric year and month from the YYYY-MM selection
    const [year, month] = this.selectedMonth.split('-').map(Number);
    // Determine the weekday on which the selected month begins
    const firstDay = new Date(year, month - 1, 1).getDay();
    // Determine the total number of days in the selected month
    const numberOfDays = new Date(year, month, 0).getDate();

    // Generate empty cells to align the first day with the correct weekday
    this.calendarBlanks = Array.from(
      { length: firstDay },
      (_, index) => index
    );

    for (let day = 1; day <= numberOfDays; day++) {
      // Format the calendar date as YYYY-MM-DD for appointment comparisons
      const dateKey =
        `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

      // Determine whether the day contains at least one future appointment
      // matching the selected service and provider search criteria
      const hasAvailability = this.allSlots.some((slot) => {
        return (
          slot.category?.toLowerCase() === this.selectedService &&
          this.getDateKey(slot.startTime) === dateKey &&
          new Date(slot.startTime).getTime() > Date.now() &&
          this.matchesProviderSearch(slot)
        );
      });

      // Add the generated calendar day and its availability status
      this.calendarDays.push({
        day,
        dateKey,
        hasAvailability,
      });
    }
  }

  // Filter available appointment slots using the current booking selections
  updateFilteredSlots(): void {
    this.filteredSlots = this.allSlots.filter((slot) => {
      const matchesService =
        slot.category?.toLowerCase() === this.selectedService;

      const matchesDate =
        this.selectedDate !== '' &&
        this.getDateKey(slot.startTime) === this.selectedDate;

      const isFuture =
        new Date(slot.startTime).getTime() > Date.now();

      const matchesProvider =
        this.matchesProviderSearch(slot);

      return (
        matchesService &&
        matchesDate &&
        isFuture &&
        matchesProvider
      );
    });

    // Clear the selected appointment if it no longer matches the filtered results
    if (
      this.selectedSlotId &&
      !this.filteredSlots.some(
        (slot) => slot._id === this.selectedSlotId
      )
    ) {
      this.selectedSlotId = '';
      this.selectedSlot = null;
      this.bookingSummary = '';
    }
  }

  // Update the selected calendar date and display its available appointment slots
  selectDate(dateKey: string): void {
    this.selectedDate = dateKey;
    this.selectedSlotId = '';
    this.selectedSlot = null;
    this.bookingSummary = '';
    this.bookingStatus = '';

    this.updateFilteredSlots();
  }

  // Store the selected appointment slot and generate its booking summary
  selectSlot(slot: AppointmentSlot): void {
    this.selectedSlot = slot;
    this.selectedSlotId = slot._id;

    const providerName =
      `${slot.provider?.firstN ?? ''} ${slot.provider?.lastN ?? ''}`.trim()
      || slot.provider?.username
      || 'Provider';

    this.bookingSummary =
      `Selected ${providerName} at ${this.formatTime(slot.startTime)}.`;

    this.bookingStatus = '';
  }

  // Submit a booking request for the currently selected appointment
  async bookAppointment(): Promise<void> {
    if (!this.selectedSlotId || this.isBooking) {
      return;
    }

    // Enable the booking state, clear previous errors, and display progress
    this.isBooking = true;
    this.bookingError = false;
    this.bookingStatus = 'Confirming your appointment...';

    try {
      // Send an authenticated POST request to book the selected appointment
      const response = await fetch(
        `/api/appointments/${this.selectedSlotId}/book`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      // Parse the backend booking response
      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || 'Booking failed. Please try again.'
        );
      }

      this.bookingStatus = result.message || 'Appointment booked successfully!';
      this.bookingError = false;
      this.bookingSummary = '';
      this.selectedSlotId = '';
      this.selectedSlot = null;

      // Update the available appointments after setting the confirmation.
      const bookedAppointmentId = result.appointment?._id || result._id;

      this.allSlots = this.allSlots.filter(
        slot => slot._id !== bookedAppointmentId
      );

      this.updateCalendar();
      this.updateFilteredSlots();

    } catch (error: unknown) {
      this.bookingStatus =
        error instanceof Error
          ? error.message
          : 'Unable to book this appointment.';
      this.bookingError = true;
    } finally {
      this.isBooking = false;
      this.cdr.detectChanges();
    }
  }

  // Convert an appointment timestamp into a YYYY-MM-DD date using the configured timezone
  getDateKey(dateValue: string): string {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: this.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(dateValue));

    const values = Object.fromEntries(
      parts.map(part => [part.type, part.value])
    );

    return `${values['year']}-${values['month']}-${values['day']}`;
  }

  // Format an appointment timestamp into a readable time using the user's timezone
  formatTime(dateValue: string): string {
    return new Date(dateValue).toLocaleTimeString('en-US', {
      timeZone: this.timeZone,
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  // Update the provider search criteria when the user changes the search input
  onProviderSearch(event: Event): void {
    this.providerSearch = (event.target as HTMLInputElement).value;

    this.updateCalendar();
    this.updateFilteredSlots();
  }

  // Determine whether an appointment's provider matches the current search criteria
  private matchesProviderSearch(slot: AppointmentSlot): boolean {
    const search = this.providerSearch.trim().toLowerCase();

    if (!search) {
      return true;
    }

    const firstName = slot.provider?.firstN || '';
    const lastName = slot.provider?.lastN || '';
    const username = slot.provider?.username || '';

    const fullName = `${firstName} ${lastName}`.trim().toLowerCase();

    return (
      fullName.includes(search) ||
      firstName.toLowerCase().includes(search) ||
      lastName.toLowerCase().includes(search) ||
      username.toLowerCase().includes(search)
    );
  }

}