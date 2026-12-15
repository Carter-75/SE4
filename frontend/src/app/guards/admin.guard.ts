/*
 * @file Checks that a user is authenticated and the user type is admin.
 * @author Samantha Gooden
 * Date last modified: 12/15/2026
 */

// Angular dependencies for dependency injection,
// route protection, and page navigation
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

// Verify authentication and restrict access to service provider routes
export const adminGuard: CanActivateFn = async () => {
    // Inject the Angular Router for unauthorized user redirection
    const router = inject(Router);

    try {
        // Retrieve the currently authenticated user's information
        const response = await fetch('/api/auth/user', {
            credentials: 'include'
        });

        // Redirect to the login page if the authentication request fails
        if (!response.ok) {
            return router.createUrlTree(['/login']);
        }

        // Parse the authenticated user's account information
        const user = await response.json();

        if (user.type === 'admin') {
            return true;
        }
        // Redirect providers to their dashboard
        if (user.type === 'provider') {
            return router.createUrlTree(['/provider']);
        }

        // Redirect customers to their dashboard
        return router.createUrlTree(['/customer']);

    } catch (error) {
        console.error('Admin authentication check failed:', error);
        return router.createUrlTree(['/login']);
    }
};
