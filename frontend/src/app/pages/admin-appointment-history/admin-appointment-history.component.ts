import { CommonModule } from '@angular/common';
import {
    ChangeDetectorRef,
    Component,
    inject,
    OnInit
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

interface ReportUser {
    _id: string;
    firstN?: string;
    lastN?: string;
    username?: string;
}

interface ApiAppointment {
    _id: string;
    category: string;
    startTime: string;
    user: ReportUser | null;
    provider: ReportUser | null;
}

interface ReportAppointment {
    id: string;
    serviceName: string;
    date: string;
    customerName: string;
    providerName: string;
    providerId: string | null;
}
interface ApiCustomer {
    _id: string;
    createdAt?: string | null;
}

interface ReportCustomer {
    id: string;
    createdDate: string;
}

interface AppointmentGroup {
    from: string;
    to: string;
    label: string;
    appointments: ReportAppointment[];
}
interface GraphBar {
    group: AppointmentGroup;
    count: number;
    x: number;
    y: number;
    width: number;
    height: number;
    labelX: number;
}

interface GraphTick {
    value: number;
    y: number;
}

@Component({
    selector: 'app-admin-appointment-history-page',
    standalone: true,
    imports: [CommonModule, BackButtonComponent],
    templateUrl: './admin-appointment-history.component.html',
    styleUrl: './admin-appointment-history.component.css',
})
export class AdminAppointmentHistoryPageComponent implements OnInit {
    private cdr = inject(ChangeDetectorRef);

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
    selectedDays: number | null = 7;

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

    constructor() {
        inject(Title).setTitle('Admin - Appointment History');
    }

    async ngOnInit(): Promise<void> {
        this.setDateRange(7);

        await Promise.all([
            this.loadTimeZone(),
            this.loadAppointments(),
            this.loadCustomers()
        ]);

        this.isLoading = false;

        if (!this.loadError) {
            this.generateReport();
        }

        this.cdr.markForCheck();
    }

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

    async loadAppointments(): Promise<void> {
        this.isLoading = true;
        this.loadError = '';

        try {
            const response = await fetch('/api/appointments/admin/reports', {
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Unable to retrieve appointment reports.');
            }

            const data: ApiAppointment[] = await response.json();

            if (!Array.isArray(data)) {
                throw new Error('Invalid appointment response.');
            }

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

            this.appointments = [];
            this.loadError = 'Unable to load appointment reports.';

        } finally {
            this.cdr.markForCheck();
        }
    }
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
    private getUserName(user: ReportUser | null): string {
        if (!user) {
            return '';
        }

        return [user.firstN, user.lastN]
            .filter(Boolean)
            .join(' ')
            .trim() || user.username || '';
    }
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

        return `${year}-${month}-${day}`;
    }
    displayDate(date: string): string {
        const [year, month, day] = date.split('-');

        return `${month}/${day}/${year}`;
    }
    setDateRange(days: number): void {
        const today = this.formatDate(new Date());

        const firstDay = new Date(today + 'T12:00:00Z');

        firstDay.setUTCDate(
            firstDay.getUTCDate() - days + 1
        );

        this.startDate = firstDay.toISOString().slice(0, 10);
        this.endDate = today;
        this.selectedDays = days;
    }
    onStartDateChange(event: Event): void {
        this.startDate = (event.target as HTMLInputElement).value;
        this.selectedDays = null;
    }

    onEndDateChange(event: Event): void {
        this.endDate = (event.target as HTMLInputElement).value;
        this.selectedDays = null;
    }
    onServiceChange(event: Event): void {
        this.serviceFilter =
            (event.target as HTMLSelectElement).value.toLowerCase();
    }
    onUserSearchChange(event: Event): void {
        this.userSearch =
            (event.target as HTMLInputElement).value;
    }

    private filterAppointments(): ReportAppointment[] {
        const searchTerm = this.userSearch.trim().toLowerCase();

        return this.appointments.filter(appointment => {

            const matchesService =
                this.serviceFilter === 'all' ||
                appointment.serviceName === this.serviceFilter;

            const matchesDate =
                appointment.date >= this.startDate &&
                appointment.date <= this.endDate;

            const matchesUser =
                searchTerm === '' ||
                appointment.customerName.toLowerCase().includes(searchTerm) ||
                appointment.providerName.toLowerCase().includes(searchTerm);

            return matchesService && matchesDate && matchesUser;
        });
    }
    private addDays(date: string, days: number): string {
        const result = new Date(date + 'T12:00:00Z');

        result.setUTCDate(result.getUTCDate() + days);

        return result.toISOString().slice(0, 10);
    }

    private daysBetween(start: string, end: string): number {
        const startTime = new Date(start + 'T12:00:00Z').getTime();
        const endTime = new Date(end + 'T12:00:00Z').getTime();

        return Math.round(
            (endTime - startTime) / 86400000
        );
    }
    private groupAppointments(
        appointments: ReportAppointment[]
    ): AppointmentGroup[] {

        const totalDays =
            this.daysBetween(this.startDate, this.endDate) + 1;

        const interval =
            totalDays <= 14
                ? 1
                : Math.ceil(totalDays / 7);

        const groups: AppointmentGroup[] = [];

        let currentDate = this.startDate;

        while (currentDate <= this.endDate) {

            let groupEnd = this.addDays(
                currentDate,
                interval - 1
            );

            if (groupEnd > this.endDate) {
                groupEnd = this.endDate;
            }

            const groupAppointments = appointments.filter(
                appointment =>
                    appointment.date >= currentDate &&
                    appointment.date <= groupEnd
            );

            groups.push({
                from: currentDate,
                to: groupEnd,
                label: this.displayDate(currentDate),
                appointments: groupAppointments
            });

            currentDate = this.addDays(groupEnd, 1);
        }

        return groups;
    }
    private countNewCustomers(): number | null {
        if (!this.customersLoaded) {
            return null;
        }

        const matchingCustomers = this.customers.filter(
            customer =>
                customer.createdDate >= this.startDate &&
                customer.createdDate <= this.endDate
        );

        const uniqueCustomerIds = new Set(
            matchingCustomers.map(customer => customer.id)
        );

        return uniqueCustomerIds.size;
    }
    private countServiceProviders(): number {
        const uniqueProviderIds = new Set(
            this.filteredAppointments
                .map(appointment => appointment.providerId)
                .filter(id => id !== null && id !== '')
        );

        return uniqueProviderIds.size;
    }
    generateReport(): void {

        if (this.isLoading || this.loadError) {
            return;
        }

        this.errorMessage = '';
        this.hideTooltip();

        if (!this.startDate || !this.endDate) {
            this.errorMessage =
                'Please select both a start date and an end date.';
            return;
        }

        if (this.startDate > this.endDate) {
            this.errorMessage =
                'The start date cannot be after the end date.';
            return;
        }

        this.filteredAppointments = this.filterAppointments();

        this.totalAppointments =
            this.filteredAppointments.length;

        this.newCustomerCount = this.countNewCustomers();
        this.providerCount = this.countServiceProviders();

        this.reportRange =
            `${this.displayDate(this.startDate)} - ` +
            `${this.displayDate(this.endDate)}`;

        this.groups = this.groupAppointments(
            this.filteredAppointments
        );
        this.buildGraph();
    }
    private buildGraph(): void {
        this.graphBars = [];
        this.graphTicks = [];
        this.rotateLabels = false;

        if (
            this.groups.length === 0 ||
            this.totalAppointments === 0
        ) {
            return;
        }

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

            const height =
                (count / maxValue) * chartHeight;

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
    showTooltip(
        event: MouseEvent,
        group: AppointmentGroup
    ): void {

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
    moveTooltip(event: MouseEvent): void {
        const offset = 14;

        const tooltip = document.getElementById('graphTooltip');

        const tooltipWidth = tooltip?.offsetWidth || 260;
        const tooltipHeight = tooltip?.offsetHeight || 180;

        const maxX = Math.max(
            8,
            window.innerWidth - tooltipWidth - 8
        );

        const maxY = Math.max(
            8,
            window.innerHeight - tooltipHeight - 8
        );

        this.tooltipX = Math.max(
            8,
            Math.min(event.clientX + offset, maxX)
        );

        this.tooltipY = Math.max(
            8,
            Math.min(event.clientY + offset, maxY)
        );
    }
    hideTooltip(): void {
        this.tooltipVisible = false;
    }
}