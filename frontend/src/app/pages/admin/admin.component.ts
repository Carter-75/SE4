/**
  File: admin-component.ts
  Description: Admin Dashboard page functionality.
  Author: Carter Moyer and Samantha Gooden
  Date last modified: 12/15/2026
 */

// Imports for Angular functionality
import {
    Component,
    inject,
    OnInit,
    ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

// Connects to the html and css files 
@Component({
    selector: 'app-admin-page',
    standalone: true,
    imports: [RouterLink, CommonModule],
    templateUrl: './admin.component.html',
    styleUrl: './admin.component.css'
})


export class AdminPageComponent implements OnInit {

    // Refresh dashboard when adminstrator's information is retrieved
    private cdr = inject(ChangeDetectorRef);

    // Handle navigation between pages
    private router = inject(Router);

    // Stores administrator display name
    adminName = '';

    // Set the browser tab title
    constructor() {
        inject(Title).setTitle('Admin Dashboard');
    }

    // Retrieve the administrator's information when the dashboard loads
    async ngOnInit(): Promise<void> {
        try {
            // Request the authenticated user's information
            const response = await fetch('/api/auth/user', {
                credentials: 'include'
            });

            // Handle unsuccessful responses
            if (!response.ok) {
                throw new Error('Unable to retrieve admin information.');
            }

            // Get the user information from the backend
            const user = await response.json();

            // Extract the name, if missing use empty strings
            const firstName = user.firstN || '';
            const lastName = user.lastN || '';

            // Combine the first and last name for display, use username as backup
            this.adminName =
                `${firstName} ${lastName}`.trim() ||
                user.username ||
                '';

        } catch (error) {
            // Log errors while retrieving admin info
            console.error('Error loading admin name:', error);
        } finally {
            // Refresh dashboard
            this.cdr.detectChanges();
        }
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

            // Redirect to the login page
            await this.router.navigate(['/login']);

        } catch (error) {
            // Log the error and notify that logout was unsuccessful
            console.error('Error logging out:', error);
            window.alert('Unable to log out. Please try again.');
        }
    }

}
