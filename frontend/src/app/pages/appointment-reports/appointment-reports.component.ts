/**
  File: appointment-reports-component.ts
  Description: Appointment Reports page functionality.
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, change detection, and page navigation
import { CommonModule } from '@angular/common';
import {
    ChangeDetectorRef,
    Component,
    inject,
    OnInit
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

// Represents customer or service provider info returned by backend
interface ReportUser {
    _id: string;
    firstN?: string;
    lastN?: string;
    username?: string;
}

// Defines the structure of appointment records returned by the backend API
interface ApiAppointment {
    _id: string;
    category: string;
    startTime: string;
    user: ReportUser | null;
    provider: ReportUser | null;
}

// Stores appointment data used for filtering and report generation
interface ReportAppointment {
    id: string;
    serviceName: string;
    date: string;
    customerName: string;
    providerName: string;
}

// Represents a date interval and the appointments associated with it
interface AppointmentGroup {
    from: string;
    to: string;
    label: string;
    appointments: ReportAppointment[];
}

// Stores the information for a graph bar
interface GraphBar {
    group: AppointmentGroup;
    count: number;
    x: number;
    y: number;
    width: number;
    height: number;
    labelX: number;
}

// Stores Y axis values for graph
interface GraphTick {
    value: number;
    y: number;
}

// Connects to HTML and CSS pages and Angular dependencies
@Component({
    selector: 'app-appointment-reports-page',
    standalone: true,
    imports: [CommonModule, BackButtonComponent],
    templateUrl: './appointment-reports.component.html',
    styleUrl: './appointment-reports.component.css',
})
export class AppointmentReportsPageComponent implements OnInit {
    // Request Angular chane detection after asynchronous data updates
    private cdr = inject(ChangeDetectorRef);

    //Default timezone used until user's preferred timezone loads
    timeZone = 'America/Chicago';

    // Appointment data
    appointments: ReportAppointment[] = [];
    filteredAppointments: ReportAppointment[] = [];
    groups: AppointmentGroup[] = [];

    // Report filters
    serviceFilter = 'all';
    startDate = '';
    endDate = '';

    //Track the selected date range preset, or null for custom date rane
    selectedDays: number | null = 7;

    // Report display
    totalAppointments = 0;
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

    // Set the broser tab title
    constructor() {
        inject(Title).setTitle('Appointment Reports');
    }

    // Initialize the appointment reports page and generate the initial report
    async ngOnInit(): Promise<void> {

        // Initialize the report with a seven-day date range
        this.setDateRange(7);
        //Load the user's timezone
        await this.loadTimeZone();
        // Retrieve appointment records from backend
        await this.loadAppointments();

        // Generate the inital report
        if (!this.loadError) {
            this.generateReport();
        }
        // Mark the component for Angular change detection
        this.cdr.markForCheck();
    }

    // Retrieve the authenticated user's timezone preference
    private async loadTimeZone(): Promise<void> {
        try {
            // Request user information 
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

    // Retrieve appointment records from the service provider reporting endpoint
    async loadAppointments(): Promise<void> {

        // Enable the loading state and clear previous loading errors
        this.isLoading = true;
        this.loadError = '';

        try {
            // Request appointment records
            const response = await fetch('/api/appointments/reports', {
                credentials: 'include'
            });

            // Handle unsuccessful responses
            if (!response.ok) {
                throw new Error('Unable to retrieve appointment reports.');
            }

            const data: ApiAppointment[] = await response.json();

            // Verify that backend returned an array of appointment records
            if (!Array.isArray(data)) {
                throw new Error('Invalid appointment response.');
            }

            // Get information for report generation
            this.appointments = data.map(appointment => ({
                id: appointment._id,
                serviceName: (appointment.category || '').trim().toLowerCase(),
                date: this.formatDate(new Date(appointment.startTime)),
                customerName: this.getUserName(appointment.user),
                providerName: this.getUserName(appointment.provider)
            }));

        } catch (error) {
            console.error('Error loading appointment reports:', error);

            this.appointments = [];
            this.loadError = 'Unable to load appointment reports.';

        } finally {
            // Disable loading state and mark for change detection
            this.isLoading = false;
            this.cdr.markForCheck();
        }
    }

    // Construct a display name from the user's name fields
    private getUserName(user: ReportUser | null): string {
        if (!user) {
            return '';
        }
        // Combine name fields, fall back to user name as backup
        return [user.firstN, user.lastN]
            .filter(Boolean)
            .join(' ')
            .trim() || user.username || '';
    }

    // Convert a timestamp into YYYY-MM-DD calendar date in the user's timezone
    private formatDate(date: Date): string {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: this.timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(date);
        // Extract the individual date components
        const year = parts.find(part => part.type === 'year')?.value;
        const month = parts.find(part => part.type === 'month')?.value;
        const day = parts.find(part => part.type === 'day')?.value;

        // Construct a sortable date string for filtering and grouping
        return `${year}-${month}-${day}`;
    }

    // Convert date to MM/DD/YYYY for display
    displayDate(date: string): string {
        const [year, month, day] = date.split('-');

        return `${month}/${day}/${year}`;
    }

    // Set an inclusive date range ending with current date for selected date range
    setDateRange(days: number): void {
        const today = this.formatDate(new Date());

        // Use UTC calendar arithmetic to avoid daylight-saving shifts
        const firstDay = new Date(today + 'T12:00:00Z');

        // Subtract days while including today in selected range
        firstDay.setUTCDate(
            firstDay.getUTCDate() - days + 1
        );
        // Update the report date boundaries  and selected preset
        this.startDate = firstDay.toISOString().slice(0, 10);
        this.endDate = today;
        this.selectedDays = days;
    }

    // Update the report start date when the user changes the date input
    onStartDateChange(event: Event): void {
        this.startDate = (event.target as HTMLInputElement).value;
        // Clear the preset for custom date range
        this.selectedDays = null;
    }

    // Update the report end date when user manually changes date input
    onEndDateChange(event: Event): void {
        this.endDate = (event.target as HTMLInputElement).value;
        // Clear the preset for custom date range
        this.selectedDays = null;
    }

    // Update the selected service category 
    onServiceChange(event: Event): void {
        this.serviceFilter =
            (event.target as HTMLSelectElement).value.toLowerCase();
    }

    // Return appointments that satisfy the selected filters
    private filterAppointments(): ReportAppointment[] {
        return this.appointments.filter(appointment => {

            // Match the selected service 
            const matchesService =
                this.serviceFilter === 'all' ||
                appointment.serviceName === this.serviceFilter;

            // Include appointments within selected date range
            const matchesDate =
                appointment.date >= this.startDate &&
                appointment.date <= this.endDate;

            return matchesService && matchesDate;
        });
    }

    // Add or subtract calendar days using UTC date arithmetic
    private addDays(date: string, days: number): string {
        const result = new Date(date + 'T12:00:00Z');
        // Adjust the calendar date by the specified number of days
        result.setUTCDate(result.getUTCDate() + days);
        // Return the resulting date in YYYY=MM-DD format
        return result.toISOString().slice(0, 10);
    }

    // Calculate the number of calendar days between two normalized dates
    private daysBetween(start: string, end: string): number {
        //Convert both dates to UTC timestamps for consistent calculations
        const startTime = new Date(start + 'T12:00:00Z').getTime();
        const endTime = new Date(end + 'T12:00:00Z').getTime();

        // Conver the difference from milliseconds to days
        return Math.round(
            (endTime - startTime) / 86400000
        );
    }

    // Group appointments into date intervals based on selcted report range
    private groupAppointments(
        appointments: ReportAppointment[]
    ): AppointmentGroup[] {
        // Calculate the total number of days, including boundaries
        const totalDays =
            this.daysBetween(this.startDate, this.endDate) + 1;

        // Use daily groups for ranges of 14 days or fewer
        // For longer ranges, increase the interval to produce at most seven groups
        const interval =
            totalDays <= 14
                ? 1
                : Math.ceil(totalDays / 7);

        // Initialize the appointment groups and begin at the selected start date
        const groups: AppointmentGroup[] = [];

        let currentDate = this.startDate;

        // Continue creating groups until the selected end date is reached
        while (currentDate <= this.endDate) {
            // Calculate the inclusive end date of the current interval
            let groupEnd = this.addDays(
                currentDate,
                interval - 1
            );

            // Prevent the final group from extending beyond the selected date range
            if (groupEnd > this.endDate) {
                groupEnd = this.endDate;
            }

            // Find appointments that fall within the current date interval
            const groupAppointments = appointments.filter(
                appointment =>
                    appointment.date >= currentDate &&
                    appointment.date <= groupEnd
            );
            // Store the date interval, display label, and associated appointments
            groups.push({
                from: currentDate,
                to: groupEnd,
                label: this.displayDate(currentDate),
                appointments: groupAppointments
            });

            // Advance to the first day of the next interval
            currentDate = this.addDays(groupEnd, 1);
        }

        return groups;
    }

    // Generate the appointment report using selected filters
    generateReport(): void {
        //Clear previous errors and hide existing tooltip
        this.errorMessage = '';
        this.hideTooltip();

        // Require both boundaries before generating
        if (!this.startDate || !this.endDate) {
            this.errorMessage =
                'Please select both a start date and an end date.';
            return;
        }

        // Prevent invalid date range
        if (this.startDate > this.endDate) {
            this.errorMessage =
                'The start date cannot be after the end date.';
            return;
        }

        // Apply selected service and date filters
        this.filteredAppointments = this.filterAppointments();

        // Calculate the total number of appointments matching filters
        this.totalAppointments =
            this.filteredAppointments.length;

        // Format the selected date range for display 
        this.reportRange =
            `${this.displayDate(this.startDate)} - ` +
            `${this.displayDate(this.endDate)}`;

        // Organize the filtered appointments into date intervals
        this.groups = this.groupAppointments(
            this.filteredAppointments
        );

        //Generate the graph
        this.buildGraph();
    }

    // Calculate SVG graph bars and axis ticks from the grouped appointments
    private buildGraph(): void {
        // Reset before generating a new report
        this.graphBars = [];
        this.graphTicks = [];
        this.rotateLabels = false;

        // Don't generate if no matching appointments
        if (
            this.groups.length === 0 ||
            this.totalAppointments === 0
        ) {
            return;
        }

        //Calculate the available graph area from chart boundaries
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

            // Convert the tick value into a vertical SVG coordinate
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

        // Use 65 percent of each group's width to leave spacing between bars
        const barWidth = groupWidth * 0.65;

        // Rotate date labels when there are many bars
        this.rotateLabels = this.groups.length > 7;

        // Generate each graph bar
        this.graphBars = this.groups.map((group, index) => {

            const count = group.appointments.length;

            // Scale the bar height relative to the maximum Y axis value
            const height =
                (count / maxValue) * chartHeight;

            // Center the bar horizontally within its assigned group
            const x =
                this.chartLeft +
                index * groupWidth +
                (groupWidth - barWidth) / 2;

            // Position the top of the bar relative to the chart baseline
            const y = this.chartBottom - height;

            // Store the bar dimensions, coordinates, and centered label position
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

    // Populate and display the tooltip for the selected appointment group
    showTooltip(
        event: MouseEvent,
        group: AppointmentGroup
    ): void {

        // Do not display tooltip for groups with no appointments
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

        // Display the populated tooltip and position near the cursor
        this.tooltipVisible = true;

        this.moveTooltip(event);
    }

    // Position the tooltip near the cursor while keeping it within the viewport
    moveTooltip(event: MouseEvent): void {
        // Maintain a small gap between cursor and tooltip
        const offset = 14;

        const tooltip = document.getElementById('graphTooltip');

        // Use measured tooltip dimensions or fallback sizes 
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

        // Clamp the horizontal position to the available viewport space
        this.tooltipX = Math.max(
            8,
            Math.min(event.clientX + offset, maxX)
        );

        // Clamp the vertical position to the available viewport space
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