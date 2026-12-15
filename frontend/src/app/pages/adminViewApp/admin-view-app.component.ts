/*
 * @file Adds functionality to the Appointment Hub page.
 * @author Samantha Gooden and Carter Moyer
 * Date last modified: 12/15/2026
 */

import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

interface Appointment {
    _id: string;
    title: string;
    category: string;
    startTime: string;
    endTime: string;
    status: string;
    provider: {
        firstN: string;
        lastN: string;
        username: string;
    } | null;
    user: {
        firstN: string;
        lastN: string;
        username: string;
    } | null;
}

@Component({
    selector: 'app-admin-view-app',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink],
    templateUrl: './admin-view-app.component.html',
    styleUrl: './adminViewApp.css'
})
export class AdminViewAppComponent implements OnInit {
    private cdr = inject(ChangeDetectorRef);
    private router = inject(Router);
    timeZone = 'America/Chicago';
    adminName = '';
    appointments: Appointment[] = [];
    loading = true;
    errorMessage = '';
    searchTerm = '';
    selectedService = 'all';
    selectedDate = '';
    cancellingId: string | null = null;
    bookingId: string | null = null;
    unbookingId: string | null = null;

    async ngOnInit(): Promise<void> {
        await Promise.all([
            this.loadAdminName(),
            this.loadAppointments()
        ]);
    }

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

    async loadAppointments() {
        this.loading = true;
        this.errorMessage = '';

        try {
            const response = await fetch('/api/appointments/admin/all', {
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Failed to retrieve appointments.');
            }

            const data = await response.json();

            if (!Array.isArray(data)) {
                throw new Error('Invalid appointment response.');
            }

            this.appointments = data;
        } catch (error) {
            console.error('Error loading appointments:', error);
            this.errorMessage = 'Unable to load appointments.';
        } finally {
            this.loading = false;
            this.cdr.detectChanges();
        }
    }

    getCustomerName(appointment: Appointment): string {
        if (!appointment.user) {
            return 'Unbooked';
        }

        return `${appointment.user.firstN} ${appointment.user.lastN}`;
    }

    getProviderName(appointment: Appointment): string {
        if (!appointment.provider) {
            return 'Unknown Provider';
        }

        return `${appointment.provider.firstN} ${appointment.provider.lastN}`;
    }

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

    formatDate(date: string): string {
        return new Date(date).toLocaleDateString('en-US', {
            timeZone: this.timeZone,
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    }

    formatTime(date: string): string {
        return new Date(date).toLocaleTimeString('en-US', {
            timeZone: this.timeZone,
            hour: 'numeric',
            minute: '2-digit'
        });
    }

    getAppointmentDate(appointment: Appointment): string {
        const date = new Date(appointment.startTime);

        if (Number.isNaN(date.getTime())) {
            return '';
        }

        // Convert the appointment date to YYYY-MM-DD
        // using the application's Chicago timezone.
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: this.timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(date);

        const year = parts.find(part => part.type === 'year')?.value;
        const month = parts.find(part => part.type === 'month')?.value;
        const day = parts.find(part => part.type === 'day')?.value;

        return `${year}-${month}-${day}`;
    }

    async cancelAppointment(appointment: Appointment): Promise<void> {
        if (this.cancellingId !== null) {
            return;
        }

        const confirmed = window.confirm(
            `Are you sure you want to cancel "${appointment.title}"?`
        );

        if (!confirmed) {
            return;
        }

        this.cancellingId = appointment._id;

        try {
            const response = await fetch(
                `/api/appointments/admin/${encodeURIComponent(appointment._id)}/cancel`,
                {
                    method: 'POST',
                    credentials: 'include'
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Failed to cancel appointment.'
                );
            }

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

    canBookAppointment(appointment: Appointment): boolean {
        if (appointment.status !== 'active' || appointment.user) {
            return false;
        }

        const startTime = new Date(appointment.startTime).getTime();

        if (Number.isNaN(startTime)) {
            return false;
        }

        return startTime > Date.now();
    }

    // Carter: Book in the Hub books the open slot for the signed-in admin, through the normal book endpoint.
    async bookAppointment(appointment: Appointment): Promise<void> {
        if (this.bookingId !== null) {
            return;
        }

        const confirmed = window.confirm(
            `Book "${appointment.title}" for your admin account?`
        );

        if (!confirmed) {
            return;
        }

        this.bookingId = appointment._id;

        try {
            const response = await fetch(
                `/api/appointments/${encodeURIComponent(appointment._id)}/book`,
                {
                    method: 'POST',
                    credentials: 'include'
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Failed to book appointment.'
                );
            }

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

    canUnbookAppointment(appointment: Appointment): boolean {
        if (appointment.status !== 'booked') {
            return false;
        }

        const startTime = new Date(appointment.startTime).getTime();

        if (Number.isNaN(startTime)) {
            return false;
        }

        const thirtyMinutes = 30 * 60 * 1000;

        return startTime - Date.now() > thirtyMinutes;
    }

    // Carter: Unbook in the Hub uses the normal unbook endpoint. Admins can unbook anyone's booking.
    async unbookAppointment(appointment: Appointment): Promise<void> {
        if (this.unbookingId !== null) {
            return;
        }

        const confirmed = window.confirm(
            `Are you sure you want to unbook "${appointment.title}"? The slot will open again.`
        );

        if (!confirmed) {
            return;
        }

        this.unbookingId = appointment._id;

        try {
            const response = await fetch(
                `/api/appointments/${encodeURIComponent(appointment._id)}/unbook`,
                {
                    method: 'POST',
                    credentials: 'include'
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Failed to unbook appointment.'
                );
            }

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

    async logout(): Promise<void> {
        try {
            const response = await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Logout failed.');
            }

            await this.router.navigate(['/login']);

        } catch (error) {
            console.error('Error logging out:', error);
            window.alert('Unable to log out. Please try again.');
        }
    }

}
