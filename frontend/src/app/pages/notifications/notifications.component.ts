/**
  File: notifications.component.ts
  Description: Notificatiosn page functionality
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { NgForOf, NgIf } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

// Defines the structure of notification records returned by the backend
interface NotificationItem {
  _id: string;
  kind: string;
  message: string;
  read: boolean;
  timeSent: string;
}

// Connnects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [NgForOf, NgIf, BackButtonComponent],
  templateUrl: './notifications.component.html',
})
// Carter: I moved notifications onto their own page here.
export class NotificationsPageComponent implements OnInit {
  // Angular dependency for change detection
  private cdr = inject(ChangeDetectorRef);
  timeZone = 'America/Chicago';
  notifications: NotificationItem[] = [];

  constructor() {
    inject(Title).setTitle('Notifications');
  }

  async ngOnInit(): Promise<void> {
    await this.loadTimeZone();
    await this.loadNotifications();
  }

  private async loadTimeZone(): Promise<void> {
    try {
      const response = await fetch('/api/auth/user', {
        credentials: 'include',
      });

      if (response.ok) {
        const user = await response.json();
        this.timeZone = user.timezone || 'America/Chicago';
      }
    } catch {
    }
  }

  get hasUnread(): boolean {
    return this.notifications.some((notification) => !notification.read);
  }

  async loadNotifications(): Promise<void> {
    try {
      const response = await fetch('/api/notifications', {
        credentials: 'include',
      });

      if (response.ok) {
        this.notifications = await response.json();
        this.cdr.detectChanges();
      }
    } catch {
    }
  }

  kindTitle(kind: string): string {
    if (kind === 'booked') {
      return 'Appointment Booked';
    }

    if (kind === 'unbooked') {
      return 'Appointment Unbooked';
    }

    if (kind === 'cancelled') {
      return 'Appointment Cancelled';
    }

    if (kind === 'reminder') {
      return 'Appointment Reminder';
    }

    if (kind === 'deletion') {
      return 'Account Deletion Request';
    }

    return 'Notification';
  }

  async markRead(notification: NotificationItem): Promise<void> {
    if (notification.read) {
      return;
    }

    try {
      const response = await fetch(`/api/notifications/${notification._id}/read`, {
        method: 'POST',
        credentials: 'include',
      });

      if (response.ok) {
        notification.read = true;
        this.cdr.detectChanges();
      }
    } catch {
    }
  }

  async hideNotification(notification: NotificationItem, event: Event): Promise<void> {
    event.stopPropagation();

    try {
      const response = await fetch(`/api/notifications/${notification._id}/hide`, {
        method: 'POST',
        credentials: 'include',
      });

      if (response.ok) {
        this.notifications = this.notifications.filter(
          (item) => item._id !== notification._id
        );
        this.cdr.detectChanges();
      }
    } catch {
    }
  }

  async markAllRead(): Promise<void> {
    try {
      const response = await fetch('/api/notifications/read-all', {
        method: 'POST',
        credentials: 'include',
      });

      if (response.ok) {
        this.notifications = this.notifications.map((notification) => ({
          ...notification,
          read: true,
        }));
        this.cdr.detectChanges();
      }
    } catch {
    }
  }

  formatSent(timeSent: string): string {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: this.timeZone,
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timeSent));
  }
}
