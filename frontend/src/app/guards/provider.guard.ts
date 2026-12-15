/*
 * @file Checks that a user is authenticated and the user type is service provider.
 * @author Samantha Gooden
 * Date last modified: 12/15/2026
 */

// Angular dependencies for dependency injection,
// route protection, and page navigation
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

// Verify authentication and restrict access to service provider routes
export const providerGuard: CanActivateFn = async () => {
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

        // Only providers can access the Provider Dashboard
        if (user.type === 'provider') {
            return true;
        }

        // Redirect administrators to the Admin Dashboard
        if (user.type === 'admin') {
            return router.createUrlTree(['/admin']);
        }

        // Redirect customers to the Customer Dashboard
        if (user.type === 'customer') {
            return router.createUrlTree(['/customer']);
        }

        // Redirect users with an unrecognized account type to the login page
        return router.createUrlTree(['/login']);

    } catch (error) {
        console.error('Provider authentication check failed:', error);
        return router.createUrlTree(['/login']);
    }
};
