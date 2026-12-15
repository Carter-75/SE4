/*
 * @file Adds functionality to the customer View Appointments page.
 * @author Carter Moyer
 * Date last modified: 12/15/2026
 */

import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

interface MineAppointment {
  _id: string;
  title: string;
  category: string;
  status: string;
  startTime: string;
  user?: { _id: string } | null;
  provider?: {
    firstN?: string;
    lastN?: string;
    username?: string;
  } | null;
}

interface AppointmentCard {
  id: string;
  title: string;
  providerName: string;
  category: string;
  categoryLabel: string;
  dateLabel: string;
  timestamp: number;
  hidden: boolean;
}

@Component({
  selector: 'app-appointments-page',
  standalone: true,
  imports: [CommonModule, BackButtonComponent],
  templateUrl: './appointments.component.html',
})
export class AppointmentsPageComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);

  timeZone = 'America/Chicago';
  appointments: AppointmentCard[] = [];
  loading = true;
  loadError = '';
  statusMessage = '';
  searchText = '';
  sortOption = 'default';
  category = 'all';
  showHidden = false;

  constructor() {
    inject(Title).setTitle('My Appointments');
  }

  async ngOnInit(): Promise<void> {
    await this.loadAppointments();
  }

  async loadAppointments(): Promise<void> {
    this.loading = true;
    this.loadError = '';
    this.cdr.detectChanges();

    try {
      const userResponse = await fetch('/api/auth/user', {
        credentials: 'include',
      });

      if (!userResponse.ok) {
        throw new Error('Unable to load appointments');
      }

      const me = await userResponse.json();
      this.timeZone = me.timezone || 'America/Chicago';

      const response = await fetch('/api/appointments/mine', {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Unable to load appointments');
      }

      const data: MineAppointment[] = await response.json();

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
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  private toCard(appointment: MineAppointment): AppointmentCard {
    const start = new Date(appointment.startTime);
    const provider = appointment.provider;
    const providerName = provider
      ? [provider.firstN, provider.lastN].filter(Boolean).join(' ') ||
        provider.username ||
        ''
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

  get upcoming(): AppointmentCard[] {
    return this.sortCards(
      this.visible().filter((appointment) => appointment.timestamp > Date.now()),
      'upcoming'
    );
  }

  get past(): AppointmentCard[] {
    return this.sortCards(
      this.visible().filter(
        (appointment) => appointment.timestamp <= Date.now()
      ),
      'past'
    );
  }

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

  private visible(): AppointmentCard[] {
    const list = this.filtered();

    return this.showHidden
      ? list
      : list.filter((appointment) => !appointment.hidden);
  }

  get hiddenCount(): number {
    return this.filtered().filter((appointment) => appointment.hidden).length;
  }

  toggleHidden(): void {
    this.showHidden = !this.showHidden;
  }

  private sortCards(
    list: AppointmentCard[],
    section: string
  ): AppointmentCard[] {
    const sorted = [...list];

    sorted.sort((a, b) => {
      if (this.sortOption === 'az') {
        return a.title.localeCompare(b.title);
      }

      if (this.sortOption === 'za') {
        return b.title.localeCompare(a.title);
      }

      if (this.sortOption === 'newest') {
        return b.timestamp - a.timestamp;
      }

      if (this.sortOption === 'oldest') {
        return a.timestamp - b.timestamp;
      }

      return section === 'upcoming'
        ? a.timestamp - b.timestamp
        : b.timestamp - a.timestamp;
    });

    return sorted;
  }

  onSearch(event: Event): void {
    this.searchText = (event.target as HTMLInputElement).value;
  }

  onSort(event: Event): void {
    this.sortOption = (event.target as HTMLSelectElement).value;
  }

  onCategory(value: string): void {
    this.category = value;
  }

  async unbook(appointment: AppointmentCard): Promise<void> {
    if (!confirm('Are you sure you want to unbook this appointment?')) {
      return;
    }

    this.statusMessage = '';
    this.cdr.detectChanges();

    try {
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

      await this.loadAppointments();
    } catch (error) {
      console.error(error);
      this.statusMessage =
        'Unable to unbook the appointment. Please try again.';
      this.cdr.detectChanges();
    }
  }
}
