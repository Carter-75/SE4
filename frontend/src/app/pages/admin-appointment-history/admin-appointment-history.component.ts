/**
  File: admin-appointment-history.component.ts
  Description: Appointment History page functionality.
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

import { CommonModule } from '@angular/common';
import {
    ChangeDetectorRef,
    Component,
    inject,
    OnInit
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

// User information associated with an appointment
interface ReportUser {
    _id: string;
    firstN?: string;
    lastN?: string;
    username?: string;
}

// Appointment information
interface ApiAppointment {
    _id: string;
    category: string;
    startTime: string;
    user: ReportUser | null;
    provider: ReportUser | null;
}

// Appointment information needed for reports
interface ReportAppointment {
    id: string;
    serviceName: string;
    date: string;
    customerName: string;
    providerName: string;
    providerId: string | null;
}

// Information about customer registration
interface ApiCustomer {
    _id: string;
    createdAt?: string | null;
}

// Customer information needed for the reports
interface ReportCustomer {
    id: string;
    createdDate: string;
}

// Represents a specified time period and stores appointment information from that period
interface AppointmentGroup {
    from: string;
    to: string;
    label: string;
    appointments: ReportAppointment[];
}

// Values used for graph bars
interface GraphBar {
    group: AppointmentGroup;
    count: number;
    x: number;
    y: number;
    width: number;
    height: number;
    labelX: number;
}

// Information for Y axis values
interface GraphTick {
    value: number;
    y: number;
}

// Connecting HTML CSS and Angular files and components
@Component({
    selector: 'app-admin-appointment-history-page',
    standalone: true,
    imports: [CommonModule, BackButtonComponent],
    templateUrl: './admin-appointment-history.component.html',
    styleUrl: './admin-appointment-history.component.css',
})

export class AdminAppointmentHistoryPageComponent implements OnInit {

    // Request Angular change detection after asynchronous data updates
    private cdr = inject(ChangeDetectorRef);

    // Default timezone used until the user preference is loaded
    timeZone = 'America/Chicago';

    // Appointment data
    appointments: ReportAppointment[] = [];
    filteredAppointments: ReportAppointment[] = [];
    groups: AppointmentGroup[] = [];

    // Customer registration data
    customers: ReportCustomer[] = [];
    customersLoaded = false;
    customerLoadError = '';

    // Report filters
    userSearch = '';
    serviceFilter = 'all';
    startDate = '';
    endDate = '';
    selectedPeriod: 'weekly' | 'monthly' | 'quarterly' | 'yearly' = 'weekly';

    // Report display
    totalAppointments = 0;
    newCustomerCount: number | null = null;
    providerCount = 0;
    reportRange = 'Select a date range to generate a report.';

    // Graph dimensions
    readonly chartLeft = 70;
    readonly chartRight = 770;
    readonly chartTop = 35;
    readonly chartBottom = 355;

    // Graph data
    graphBars: GraphBar[] = [];
    graphTicks: GraphTick[] = [];
    rotateLabels = false;

    // Graph tooltip
    tooltipVisible = false;
    tooltipX = 0;
    tooltipY = 0;

    tooltipDate = '';
    tooltipCount = 0;

    tooltipCustomers: string[] = [];
    tooltipProviders: string[] = [];

    // Loading and error states
    isLoading = true;
    loadError = '';
    errorMessage = '';

    // Set the browser tab title for the appointment history page
    constructor() {
        inject(Title).setTitle('Admin - Appointment History');
    }

    // Initialize the date range, load report data, and generate the initial report
    async ngOnInit(): Promise<void> {
        this.setDateRange(7);

        // Fetch timezone and customer/appointment data
        await Promise.all([
            this.loadTimeZone(),
            this.loadAppointments(),
            this.loadCustomers()
        ]);

        this.isLoading = false;

        // Generate the report if appointment data loaded successfully
        if (!this.loadError) {
            this.generateReport();
        }

        this.cdr.markForCheck();
    }

    // Retrieve the signed-in administrator timezone, or using default 
    private async loadTimeZone(): Promise<void> {
        try {
            const response = await fetch('/api/auth/user', {
                credentials: 'include'
            });

            if (response.ok) {
                const user = await response.json();
                this.timeZone = user.timezone || 'America/Chicago';
            }
        } catch {
        }
    }

    // Retrieve appointment records
    async loadAppointments(): Promise<void> {
        this.isLoading = true;
        this.loadError = '';

        try {
            // Include session cookies so the backend can authenticate the request
            const response = await fetch('/api/appointments/admin/reports', {
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Unable to retrieve appointment reports.');
            }

            const data: ApiAppointment[] = await response.json();

            // Ensure the API returned an array before processing the records
            if (!Array.isArray(data)) {
                throw new Error('Invalid appointment response.');
            }

            // Storing the data needed for the reports to be used by the ReportAppointment interface
            this.appointments = data.map(appointment => ({
                id: appointment._id,
                serviceName: (appointment.category || '').trim().toLowerCase(),
                date: this.formatDate(new Date(appointment.startTime)),
                customerName: this.getUserName(appointment.user),
                providerName: this.getUserName(appointment.provider),
                providerId: appointment.provider?._id ?? null
            }));

        } catch (error) {
            console.error('Error loading appointment reports:', error);

            // Prevent outdated appointment data from being displayed if API request fails
            this.appointments = [];
            this.loadError = 'Unable to load appointment reports.';

        } finally {
            this.cdr.markForCheck();
        }
    }

    // Retrieve customer registration records for New Customers statistic
    async loadCustomers(): Promise<void> {
        this.customersLoaded = false;
        this.customerLoadError = '';

        try {
            const response = await fetch(
                '/api/auth/admin/reports/customers',
                {
                    credentials: 'include'
                }
            );

            if (!response.ok) {
                throw new Error(
                    'Unable to retrieve customer registration data.'
                );
            }

            const data: ApiCustomer[] = await response.json();

            if (!Array.isArray(data)) {
                throw new Error('Invalid customer response.');
            }

            // Discard records without an ID or valid registration date
            this.customers = data
                .filter(customer =>
                    customer._id &&
                    customer.createdAt &&
                    !Number.isNaN(Date.parse(customer.createdAt))
                )
                .map(customer => ({
                    id: customer._id,
                    createdDate: this.formatDate(
                        new Date(customer.createdAt!)
                    )
                }));

            // Allow the data to be used in the summary calculation
            this.customersLoaded = true;

        } catch (error) {
            console.error(
                'Error loading customer registration data:',
                error
            );

            this.customers = [];
            this.customerLoadError =
                'Unable to load customer registration data.';

        } finally {
            this.cdr.markForCheck();
        }
    }

    // Combine first and last name for display, otherwise show username
    private getUserName(user: ReportUser | null): string {
        if (!user) {
            return '';
        }

        return [user.firstN, user.lastN]
            .filter(Boolean)
            .join(' ')
            .trim() || user.username || '';
    }

    // Convert a timestamp to YYYY-MM-DD using the current timezone
    private formatDate(date: Date): string {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: this.timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(date);

        const year = parts.find(part => part.type === 'year')?.value;
        const month = parts.find(part => part.type === 'month')?.value;
        const day = parts.find(part => part.type === 'day')?.value;

        // Use a string to allow it to be sorted
        return `${year}-${month}-${day}`;
    }

    // Convert date to MM/DD/YYYY for display
    displayDate(date: string): string {
        const [year, month, day] = date.split('-');

        return `${month}/${day}/${year}`;
    }

    // Sets the date range based on current date and selected number of days
    setDateRange(days: number): void {
        const today = this.formatDate(new Date());

        // Use UTC calender arithmetic to account for daylight savings time shifts
        const firstDay = new Date(today + 'T12:00:00Z');

        firstDay.setUTCDate(
            firstDay.getUTCDate() - days + 1
        );

        this.startDate = firstDay.toISOString().slice(0, 10);
        this.endDate = today;
    }
    // Change the graph grouping without changing the date range.
    setPeriod(
        period: 'weekly' | 'monthly' | 'quarterly' | 'yearly'
    ): void {

        this.selectedPeriod = period;

        this.generateReport();
    }


    // Determine the X-axis title.
    get axisTitle(): string {

        switch (this.selectedPeriod) {

            case 'weekly':
                return 'Appointment Week';

            case 'monthly':
                return 'Appointment Month';

            case 'quarterly':
                return 'Appointment Quarter';

            case 'yearly':
                return 'Appointment Year';
        }
    }

    // Uodate the selected start date from the data input
    onStartDateChange(event: Event): void {
        this.startDate = (event.target as HTMLInputElement).value;
    }

    // Update the selected end date from the data input
    onEndDateChange(event: Event): void {
        this.endDate = (event.target as HTMLInputElement).value;
    }

    // Update based on selected service
    onServiceChange(event: Event): void {
        this.serviceFilter =
            (event.target as HTMLSelectElement).value.toLowerCase();
    }
    // Store the name in the search bar
    onUserSearchChange(event: Event): void {
        this.userSearch =
            (event.target as HTMLInputElement).value;
    }

    // Return appointments matching the selected options for service, date, and name
    private filterAppointments(): ReportAppointment[] {
        const searchTerm = this.userSearch.trim().toLowerCase();

        return this.appointments.filter(appointment => {

            // Match the selected service 
            const matchesService =
                this.serviceFilter === 'all' ||
                appointment.serviceName === this.serviceFilter;

            // Match based on date range including the selected dates
            const matchesDate =
                appointment.date >= this.startDate &&
                appointment.date <= this.endDate;

            // Match based on names 
            const matchesUser =
                searchTerm === '' ||
                appointment.customerName.toLowerCase().includes(searchTerm) ||
                appointment.providerName.toLowerCase().includes(searchTerm);

            return matchesService && matchesDate && matchesUser;
        });
    }

    // Add or subtract calendar days using UTC date arithmetic 
    // Used when calculating boundaries of calendar periods
    private addDays(date: string, days: number): string {
        const result = new Date(date + 'T12:00:00Z');

        result.setUTCDate(result.getUTCDate() + days);

        return result.toISOString().slice(0, 10);
    }

    // Group appointments into actual calendar periods.
    private groupAppointments(
        appointments: ReportAppointment[]
    ): AppointmentGroup[] {

        const groups: AppointmentGroup[] = [];

        // Convert the selected start date into a calendar date.
        let current = new Date(
            this.startDate + 'T12:00:00Z'
        );

        const last = new Date(
            this.endDate + 'T12:00:00Z'
        );


        // Align the first group with its calendar period.
        switch (this.selectedPeriod) {

            case 'weekly':

                // Each week begins on Monday.
                const day = (current.getUTCDay() + 6) % 7;

                current.setUTCDate(
                    current.getUTCDate() - day
                );

                break;

            case 'monthly':

                // First day of the month.
                current.setUTCDate(1);

                break;

            case 'quarterly':

                // First day of the quarter.
                current.setUTCDate(1);

                current.setUTCMonth(
                    Math.floor(current.getUTCMonth() / 3) * 3
                );

                break;

            case 'yearly':

                // January 1st.
                current.setUTCMonth(0, 1);

                break;
        }


        // Create a group for each calendar period.
        while (current <= last) {

            const next = new Date(current);

            let label = '';


            // Determine the next period and graph label.
            switch (this.selectedPeriod) {

                case 'weekly':

                    next.setUTCDate(
                        current.getUTCDate() + 7
                    );

                    label = this.displayDate(
                        current.toISOString().slice(0, 10)
                    );

                    break;

                case 'monthly':

                    next.setUTCMonth(
                        current.getUTCMonth() + 1
                    );

                    label = current.toLocaleDateString('en-US', {
                        month: 'short',
                        year: 'numeric',
                        timeZone: 'UTC'
                    });

                    break;

                case 'quarterly':

                    next.setUTCMonth(
                        current.getUTCMonth() + 3
                    );

                    const quarter =
                        Math.floor(current.getUTCMonth() / 3) + 1;

                    label =
                        `Q${quarter} ${current.getUTCFullYear()}`;

                    break;

                case 'yearly':

                    next.setUTCFullYear(
                        current.getUTCFullYear() + 1
                    );

                    label = String(
                        current.getUTCFullYear()
                    );

                    break;
            }


            // Find the beginning and end of this period.
            let groupStart =
                current.toISOString().slice(0, 10);

            let groupEnd = this.addDays(
                next.toISOString().slice(0, 10),
                -1
            );


            // Keep appointments within the selected date range.
            if (groupStart < this.startDate) {

                groupStart = this.startDate;
            }

            if (groupEnd > this.endDate) {

                groupEnd = this.endDate;
            }


            // Find appointments within this calendar period.
            const groupAppointments = appointments.filter(
                appointment =>
                    appointment.date >= groupStart &&
                    appointment.date <= groupEnd
            );


            // Store the group for the graph.
            groups.push({

                from: groupStart,

                to: groupEnd,

                label: label,

                appointments: groupAppointments

            });


            // Move to the next calendar period.
            current = next;
        }

        return groups;
    }

    // Count distinct customer accounts created during the selected date range
    private countNewCustomers(): number | null {
        if (!this.customersLoaded) {
            // Return null if data is not loaded
            return null;
        }

        const matchingCustomers = this.customers.filter(
            customer =>
                customer.createdDate >= this.startDate &&
                customer.createdDate <= this.endDate
        );

        // Filter out duplicate customers using their ID 
        const uniqueCustomerIds = new Set(
            matchingCustomers.map(customer => customer.id)
        );

        return uniqueCustomerIds.size;
    }

    // Count distinct service providers associated with filtered appointments
    private countServiceProviders(): number {
        const uniqueProviderIds = new Set(
            this.filteredAppointments
                .map(appointment => appointment.providerId)
                .filter(id => id !== null && id !== '')
        );

        return uniqueProviderIds.size;
    }
    // Use the filters to generate the report statistics, calendar groups, and graph
    generateReport(): void {

        // Wait for data to load before generating
        if (this.isLoading || this.loadError) {
            return;
        }

        // Clear previous validation errors and hide outdated tooltip
        this.errorMessage = '';
        this.hideTooltip();

        // Require both date boundaries before generating
        if (!this.startDate || !this.endDate) {
            this.errorMessage =
                'Please select both a start date and an end date.';
            return;
        }

        // Don't allow start date after the end date
        if (this.startDate > this.endDate) {
            this.errorMessage =
                'The start date cannot be after the end date.';
            return;
        }

        // Apply the selected filters and calculate the report values
        this.filteredAppointments = this.filterAppointments();

        this.totalAppointments =
            this.filteredAppointments.length;

        this.newCustomerCount = this.countNewCustomers();
        this.providerCount = this.countServiceProviders();

        // Format the date range for the heading
        this.reportRange =
            `${this.displayDate(this.startDate)} - ` +
            `${this.displayDate(this.endDate)}`;

        this.groups = this.groupAppointments(
            this.filteredAppointments
        );
        this.buildGraph();
    }

    // Calculate SVG graph coordinates and axis ticks from the grouped appointments
    private buildGraph(): void {

        // Reset graph values
        this.graphBars = [];
        this.graphTicks = [];
        this.rotateLabels = false;

        // Do not generate if no matching appointments
        if (
            this.groups.length === 0 ||
            this.totalAppointments === 0
        ) {
            return;
        }

        // Calculate the available graph area from the chart boundaries
        const chartWidth =
            this.chartRight - this.chartLeft;

        const chartHeight =
            this.chartBottom - this.chartTop;

        // Find the largest appointment count
        const maxCount = Math.max(
            ...this.groups.map(group => group.appointments.length),
            4
        );

        // Round up to a multiple of four
        const maxValue = Math.ceil(maxCount / 4) * 4;

        // Generate horizontal gridlines and axis labels
        for (let i = 0; i <= 4; i++) {
            const value = (maxValue / 4) * i;

            const y =
                this.chartBottom -
                (value / maxValue) * chartHeight;

            this.graphTicks.push({
                value,
                y
            });
        }

        // Calculate bar spacing and width
        const groupWidth =
            chartWidth / this.groups.length;

        const barWidth = groupWidth * 0.65;

        // Rotate date labels when there are many bars
        this.rotateLabels = this.groups.length > 7;

        // Generate each graph bar
        this.graphBars = this.groups.map((group, index) => {

            const count = group.appointments.length;

            // Scale each bar height relative to the maximum Y-axis value
            const height =
                (count / maxValue) * chartHeight;

            // Center the bar within its calendar group 
            const x =
                this.chartLeft +
                index * groupWidth +
                (groupWidth - barWidth) / 2;

            const y = this.chartBottom - height;

            return {
                group,
                count,
                x,
                y,
                width: barWidth,
                height,
                labelX: x + barWidth / 2
            };
        });
    }

    // Populate and display the tooltip for the selected graph bar
    showTooltip(
        event: MouseEvent,
        group: AppointmentGroup
    ): void {
        // Do not display tooltip for empty calendar group0
        if (group.appointments.length === 0) {
            this.hideTooltip();
            return;
        }

        // Display a single date or date range
        this.tooltipDate =
            group.from === group.to
                ? this.displayDate(group.from)
                : `${this.displayDate(group.from)} - ` +
                `${this.displayDate(group.to)}`;

        // Number of appointments in the selected bar
        this.tooltipCount = group.appointments.length;

        // Retrieve unique customer names
        this.tooltipCustomers = [
            ...new Set(
                group.appointments
                    .map(appointment => appointment.customerName)
                    .filter(Boolean)
            )
        ];

        // Retrieve unique provider names
        this.tooltipProviders = [
            ...new Set(
                group.appointments
                    .map(appointment => appointment.providerName)
                    .filter(Boolean)
            )
        ];

        this.tooltipVisible = true;

        this.moveTooltip(event);
    }

    // Position the tooltip near the cursor while keeping it within the viewport 
    moveTooltip(event: MouseEvent): void {
        const offset = 14;

        const tooltip = document.getElementById('graphTooltip');

        // Use meaured tooltip dimensions or fallback sizes
        const tooltipWidth = tooltip?.offsetWidth || 260;
        const tooltipHeight = tooltip?.offsetHeight || 180;

        // Calculate the maximum coordinates with an eight-pixel viewport margin
        const maxX = Math.max(
            8,
            window.innerWidth - tooltipWidth - 8
        );

        const maxY = Math.max(
            8,
            window.innerHeight - tooltipHeight - 8
        );

        // Clamp the cursor-relative position to the available viewport space
        this.tooltipX = Math.max(
            8,
            Math.min(event.clientX + offset, maxX)
        );

        this.tooltipY = Math.max(
            8,
            Math.min(event.clientY + offset, maxY)
        );
    }
    // Hide the graph tooltip when it is no longer needed 
    hideTooltip(): void {
        this.tooltipVisible = false;
    }
}