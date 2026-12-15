/**
  File: admin-view-app-component.ts
  Description: Admin appointment hub page functionality.
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

// Defines the structure of appointment records returned by the backend
interface Appointment {
    // Appointment info
    _id: string;
    title: string;
    category: string;
    // Scheduling and status info
    startTime: string;
    endTime: string;
    status: string;
    // Info about provider who created the appointment
    provider: {
        firstN: string;
        lastN: string;
        username: string;
    } | null;
    // Info about user who booked the appointment
    user: {
        firstN: string;
        lastN: string;
        username: string;
    } | null;
}

// Connnects to HTML and CSS pages and Angular dependencies
@Component({
    selector: 'app-admin-view-app',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink],
    templateUrl: './admin-view-app.component.html',
    styleUrl: './adminViewApp.css'
})

export class AdminViewAppComponent implements OnInit {
    // Angular dependencies for change detection and navigation
    private cdr = inject(ChangeDetectorRef);
    private router = inject(Router);

    // Administrator info and timezone preference
    timeZone = 'America/Chicago';
    adminName = '';

    // Appointment records retrieved from the backend
    appointments: Appointment[] = [];

    // Loading and error states
    loading = true;
    errorMessage = '';

    //Appointment search and filter criteria 
    searchTerm = '';
    selectedService = 'all';
    selectedDate = '';

    // Track appointment operations currently in progress 
    cancellingId: string | null = null;
    bookingId: string | null = null;
    unbookingId: string | null = null;


    // Initialize the Admin Appointment Hub when the component loads
    async ngOnInit(): Promise<void> {

        // Retrieve admin info and appointments
        await Promise.all([
            this.loadAdminName(),
            this.loadAppointments()
        ]);
    }

    // Retrieve the user's name and timezone preference
    async loadAdminName(): Promise<void> {
        try {
            const response = await fetch('/api/auth/user', {
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Unable to retrieve admin information.');
            }

            const user = await response.json();
            this.timeZone = user.timezone || 'America/Chicago';

            const firstName = user.firstN || '';
            const lastName = user.lastN || '';

            this.adminName =
                `${firstName} ${lastName}`.trim() ||
                user.username ||
                '';

        } catch (error) {
            console.error('Error loading admin name:', error);
        } finally {
            this.cdr.detectChanges();
        }
    }

    // Retrieve all appointment records
    async loadAppointments() {

        // Enable the loading state and clear previous error messages
        this.loading = true;
        this.errorMessage = '';

        try {
            // Request appointment records
            const response = await fetch('/api/appointments/admin/all', {
                credentials: 'include'
            });

            // Handle unsuccesful appointment requests
            if (!response.ok) {
                throw new Error('Failed to retrieve appointments.');
            }

            const data = await response.json();

            // Verify that the backend returned an array of appointment records
            if (!Array.isArray(data)) {
                throw new Error('Invalid appointment response.');
            }

            // Store the retrieved records for display and filtering
            this.appointments = data;
        } catch (error) {
            console.error('Error loading appointments:', error);
            this.errorMessage = 'Unable to load appointments.';
        } finally {
            // Disable the loading state and refresh
            this.loading = false;
            this.cdr.detectChanges();
        }
    }

    // Return the display name of the user who booked the appointment
    getCustomerName(appointment: Appointment): string {
        // Display unbooked when no user is associated with the appointment
        if (!appointment.user) {
            return 'Unbooked';
        }

        return `${appointment.user.firstN} ${appointment.user.lastN}`;
    }

    // Provide a fallback when service provider info is unavailable
    getProviderName(appointment: Appointment): string {
        if (!appointment.provider) {
            return 'Unknown Provider';
        }

        return `${appointment.provider.firstN} ${appointment.provider.lastN}`;
    }

    // Return appointments that satisfy the current search and filter criteria
    get filteredAppointments(): Appointment[] {
        const search = this.searchTerm.trim().toLowerCase();

        return this.appointments.filter(appointment => {
            const customerName = this.getCustomerName(appointment).toLowerCase();
            const providerName = this.getProviderName(appointment).toLowerCase();

            // Filter by customer or provider
            const matchesSearch =
                customerName.includes(search) ||
                providerName.includes(search);

            // Filter by service category
            const matchesService =
                this.selectedService === 'all' ||
                appointment.category?.toLowerCase() === this.selectedService;

            // Filter by appointment date
            const matchesDate =
                !this.selectedDate ||
                this.getAppointmentDate(appointment) === this.selectedDate;

            // All three conditions must match
            return matchesSearch && matchesService && matchesDate;
        });
    }

    // Format an appointment timestamp as a readable date in the preferred timezone
    formatDate(date: string): string {
        return new Date(date).toLocaleDateString('en-US', {
            timeZone: this.timeZone,
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    }

    // Format an appointment timestamp as a readable time in the preferred timezone
    formatTime(date: string): string {
        return new Date(date).toLocaleTimeString('en-US', {
            timeZone: this.timeZone,
            hour: 'numeric',
            minute: '2-digit'
        });
    }

    // Return the appointment's calendar date in YYYY-MM-DD format
    getAppointmentDate(appointment: Appointment): string {
        const date = new Date(appointment.startTime);

        // Return an empty string if the timestamp is invalid
        if (Number.isNaN(date.getTime())) {
            return '';
        }

        // Convert the appointment date to YYYY-MM-DD
        // using the preferred timezone
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: this.timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(date);

        // Extract the calendar date components
        const year = parts.find(part => part.type === 'year')?.value;
        const month = parts.find(part => part.type === 'month')?.value;
        const day = parts.find(part => part.type === 'day')?.value;

        // Construct a date string compatible with the date filter input
        return `${year}-${month}-${day}`;
    }

    // Cancel the selected appointment after recieving administrator confirmation
    async cancelAppointment(appointment: Appointment): Promise<void> {
        // Prevent another cancellation request while one is in progress
        if (this.cancellingId !== null) {
            return;
        }
        // Ask to confirm the cancellation
        const confirmed = window.confirm(
            `Are you sure you want to cancel "${appointment.title}"?`
        );

        // Don't cancel if declined
        if (!confirmed) {
            return;
        }
        // Keep track of the appointment being cancelled 
        this.cancellingId = appointment._id;

        try {
            // Send an authenticaed cancellation request to the endpoint
            const response = await fetch(
                `/api/appointments/admin/${encodeURIComponent(appointment._id)}/cancel`,
                {
                    method: 'POST',
                    credentials: 'include'
                }
            );

            const result = await response.json();

            // Error message from backend
            if (!response.ok) {
                throw new Error(
                    result.message || 'Failed to cancel appointment.'
                );
            }
            // Reload appointment records and notify success
            await this.loadAppointments();

            window.alert('Appointment cancelled successfully.');

        } catch (error) {
            console.error('Error cancelling appointment:', error);

            window.alert(
                error instanceof Error
                    ? error.message
                    : 'Unable to cancel appointment.'
            );
        } finally {
            this.cancellingId = null;
            this.cdr.detectChanges();
        }
    }

    // Determine whether an appointment is available for booking
    canBookAppointment(appointment: Appointment): boolean {
        // Only active appointments that are not booked are available 
        if (appointment.status !== 'active' || appointment.user) {
            return false;
        }

        const startTime = new Date(appointment.startTime).getTime();
        // Prevent booking with invalid start time
        if (Number.isNaN(startTime)) {
            return false;
        }
        // Only allow appointments in the future 
        return startTime > Date.now();
    }

    // Carter: Book in the Hub books the open slot for the signed-in admin, through the normal book endpoint.
    async bookAppointment(appointment: Appointment): Promise<void> {
        // Prevent another booking request while one is in progress
        if (this.bookingId !== null) {
            return;
        }
        // Confirm that an administrator wants to book
        const confirmed = window.confirm(
            `Book "${appointment.title}" for your admin account?`
        );
        // Don't book if declined
        if (!confirmed) {
            return;
        }

        // Track the appointment being booked
        this.bookingId = appointment._id;

        try {
            // Send a request to the booking endpoint
            const response = await fetch(
                `/api/appointments/${encodeURIComponent(appointment._id)}/book`,
                {
                    method: 'POST',
                    credentials: 'include'
                }
            );

            const result = await response.json();

            // Use the error message from the backend
            if (!response.ok) {
                throw new Error(
                    result.message || 'Failed to book appointment.'
                );
            }

            // Reload appointment records and notify success
            await this.loadAppointments();

            window.alert('Appointment booked successfully.');

        } catch (error) {
            console.error('Error booking appointment:', error);

            window.alert(
                error instanceof Error
                    ? error.message
                    : 'Unable to book appointment.'
            );
        } finally {
            this.bookingId = null;
            this.cdr.detectChanges();
        }
    }

    // Determine whether an existing booking can be removed
    canUnbookAppointment(appointment: Appointment): boolean {
        // Only appointments with a booked status can be unbooked
        if (appointment.status !== 'booked') {
            return false;
        }

        const startTime = new Date(appointment.startTime).getTime();

        // Prevent unbooking appointments with an invalid start time
        if (Number.isNaN(startTime)) {
            return false;
        }

        // Convert the 30 minute unbooking restriction to milliseconds
        const thirtyMinutes = 30 * 60 * 1000;

        // Only allow unbooking more than 30 minutes before appointment start time
        return startTime - Date.now() > thirtyMinutes;
    }

    // Carter: Unbook in the Hub uses the normal unbook endpoint. Admins can unbook anyone's booking.
    async unbookAppointment(appointment: Appointment): Promise<void> {
        // Prevent another unbooking request while on is already in progress
        if (this.unbookingId !== null) {
            return;
        }

        // Confirm that the administrator wants to remove the booking
        const confirmed = window.confirm(
            `Are you sure you want to unbook "${appointment.title}"? The slot will open again.`
        );

        // Don't unbook if decline
        if (!confirmed) {
            return;
        }

        // Track the appointment being unbooked
        this.unbookingId = appointment._id;

        try {
            // Send an authenticated request to the standard unbooking endpoint
            const response = await fetch(
                `/api/appointments/${encodeURIComponent(appointment._id)}/unbook`,
                {
                    method: 'POST',
                    credentials: 'include'
                }
            );

            const result = await response.json();

            // Use the error message from the backend
            if (!response.ok) {
                throw new Error(
                    result.message || 'Failed to unbook appointment.'
                );
            }

            // Reload appointment records and notify success
            await this.loadAppointments();

            window.alert('Appointment unbooked successfully.');

        } catch (error) {
            console.error('Error unbooking appointment:', error);

            window.alert(
                error instanceof Error
                    ? error.message
                    : 'Unable to unbook appointment.'
            );
        } finally {
            this.unbookingId = null;
            this.cdr.detectChanges();
        }
    }

    // Determine whether an appointment is eligible for cancellation
    canCancelAppointment(appointment: Appointment): boolean {
        // Already cancelled appointments cannot be cancelled again
        if (appointment.status === 'cancelled') {
            return false;
        }

        const startTime = new Date(appointment.startTime).getTime();

        // Invalid appointment dates should not be cancellable
        if (Number.isNaN(startTime)) {
            return false;
        }

        // Appointments must start more than 30 minutes from now
        const thirtyMinutes = 30 * 60 * 1000;

        return startTime - Date.now() > thirtyMinutes;
    }

    // Log out and redirect to login page
    async logout(): Promise<void> {
        try {
            // Send a POST request to terminate the session
            const response = await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'include'
            });

            // Verify that the backend successfully processed the logout request
            if (!response.ok) {
                throw new Error('Logout failed.');
            }

            // Redirect to login page
            await this.router.navigate(['/login']);

        } catch (error) {
            console.error('Error logging out:', error);
            window.alert('Unable to log out. Please try again.');
        }
    }

}
