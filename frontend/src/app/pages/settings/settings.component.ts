/*
 * @file Adds functionality to the Settings page.
 * @author Samantha Gooden, Carter Moyer, Gandharv Eadara, and Charlie Vehige
 * Date last modified: 12/15/2026
 */

// Angular dependencies for component initialization, forms, change detection, and page navigation
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BackButtonComponent } from '../../components/back-button/back-button.component';

// Connnects to HTML and CSS pages and Angular dependencies
@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BackButtonComponent],
  templateUrl: './settings.component.html',
})
export class SettingsPageComponent implements OnInit {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);

  isProvider = false;
  fromCustomer = false;
  backFallback = '/customer';
  today = '';
  id = '';
  firstN = '';
  lastN = '';
  dob = '';
  qualifications = '';
  // Carter: The zones the dropdown offers. All times for this user are shown in the zone they pick.
  timezone = 'America/Chicago';
  timezones = [
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Phoenix',
    'America/Los_Angeles',
    'America/Anchorage',
    'Pacific/Honolulu',
    'UTC',
  ];
  serviceTypes: string[] = [];
  newServiceType = 'beauty';
  accountStatus = '';
  accountError = false;
  typeStatus = '';
  typeError = false;

  constructor() {
    inject(Title).setTitle('Settings');
    const from = this.route.snapshot.queryParamMap.get('from');
    this.fromCustomer = from === 'customer';
    this.backFallback = from === 'provider' ? '/provider' : '/customer';

    const now = new Date();

    this.today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
  }

  async ngOnInit(): Promise<void> {
    try {
      const response = await fetch('/api/auth/user', {
        credentials: 'include',
      });

      if (response.ok) {
        const user = await response.json();
        this.isProvider = user.type === 'provider';

        // Carter: Admins go back to the admin dashboard. I added this when I gave admins access to Settings.
        if (user.type === 'admin') {
          this.backFallback = '/admin';
        }
        this.id = user.id;
        this.firstN = user.firstN || '';
        this.lastN = user.lastN || '';
        this.dob = user.dob || '';
        this.qualifications = user.qualifications || '';
        this.timezone = user.timezone || 'America/Chicago';
        this.serviceTypes = Array.isArray(user.serviceType)
          ? user.serviceType
          : [];
        this.cdr.detectChanges();
      }
    } catch {
    }
  }

  // Carter: Sends the account fields to edit-account. Qualifications only goes for providers.
  async saveAccount(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    this.accountStatus = '';
    this.accountError = false;
    this.cdr.detectChanges();

    const body: Record<string, string> = {
      firstN: this.firstN,
      lastN: this.lastN,
      dob: this.dob,
      timezone: this.timezone,
    };

    if (this.isProvider) {
      body['qualifications'] = this.qualifications;
    }

    try {
      const response = await fetch('/api/auth/edit-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(body),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Could not update account.');
      }

      const updated = result.user || result;
      this.firstN = updated.firstN || this.firstN;
      this.lastN = updated.lastN || this.lastN;
      this.dob = updated.dob || this.dob;
      this.qualifications = updated.qualifications || this.qualifications;
      this.accountStatus = result.message || 'Account updated.';
    } catch (error: unknown) {
      this.accountError = true;
      this.accountStatus =
        error instanceof Error ? error.message : 'Could not update account.';
    } finally {
      this.cdr.detectChanges();
    }
  }

  async addServiceType(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    this.typeStatus = '';
    this.typeError = false;
    this.cdr.detectChanges();

    try {
      const response = await fetch('/api/auth/service-types', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ serviceType: this.newServiceType }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Could not add service type.');
      }

      this.serviceTypes = Array.isArray(result.serviceType)
        ? result.serviceType
        : this.serviceTypes;
      this.typeStatus = result.message || 'Service type added.';
    } catch (error: unknown) {
      this.typeError = true;
      this.typeStatus =
        error instanceof Error ? error.message : 'Could not add service type.';
    } finally {
      this.cdr.detectChanges();
    }
  }

  // Open the user manual PDF in a new browser tab.
  openUserManual(): void {
    window.open('/documents/user-manual.pdf', '_blank', 'noopener,noreferrer');
  }

  async logout(): Promise<void> {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
    } finally {
      await this.router.navigate(['/login']);
    }
  }

  /*
   * Sends a notification to administrators when a user requests account deletion.
   */
  async requestDeletion(): Promise<void> {
    // Ask user to confirm the account deletion request
    if (!confirm('Are you sure you want to request that your account be deleted?')) {
      return;
    }

    let statusMessage = '';
    this.cdr.detectChanges();

    // Send notification to administrators
    try {
      const response = await fetch(
        `/api/auth/${encodeURIComponent(this.id)}/requestDeletion`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );

      if (!response.ok) {
        const data = await response.json().catch(() => null);

        statusMessage =
          data?.message || 'Unable to send account deletion request. Please try again.';

        this.cdr.detectChanges();

        // Display the error in a popup
        window.alert(statusMessage);

        return;
      }

      // Display confirmation message to user when request is successfully sent
      window.alert("Your request has been sent to an administrator for approval.");

    } catch (error) {
      console.error(error);

      statusMessage = 'Unable to send account deletion request. Please try again.';

      this.cdr.detectChanges();

      // Display the error in a popup
      window.alert(statusMessage);
    }
  }
}
