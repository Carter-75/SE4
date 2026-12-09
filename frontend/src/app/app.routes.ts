import { Routes } from '@angular/router';
import { LoginPageComponent } from './pages/login/login.component';
import { RegisterPageComponent } from './pages/register/register.component';
import { AvailabilityPageComponent } from './pages/availability/availability.component';
import { BookingPageComponent } from './pages/booking/booking.component';
import { CustomerPageComponent } from './pages/customer/customer.component';
import { ProviderPageComponent } from './pages/provider/provider.component';
import { SettingsPageComponent } from './pages/settings/settings.component';
import { AppointmentsPageComponent } from './pages/appointments/appointments.component';
import { ProviderAppointmentsPageComponent } from './pages/provider-appointments/provider-appointments.component';
import { AdminPageComponent } from './pages/admin/admin.component';
import { adminGuard } from './guards/admin.guard';
import { customerGuard } from './guards/customer.guard';
import { providerGuard } from './guards/provider.guard';
import { AdminViewAppComponent } from './pages/adminViewApp/admin-view-app.component';
import { UserControlPageComponent } from './pages/user-control/user-control.component';
import { NotificationsPageComponent } from './pages/notifications/notifications.component';
import { AppointmentReportsPageComponent } from './pages/appointment-reports/appointment-reports.component';
import { AdminAppointmentHistoryPageComponent } from './pages/admin-appointment-history/admin-appointment-history.component';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginPageComponent },
  { path: 'register', component: RegisterPageComponent },
  { path: 'availability', component: AvailabilityPageComponent },
  { path: 'booking', component: BookingPageComponent },
  { path: 'customer', component: CustomerPageComponent, canActivate: [customerGuard] },
  { path: 'provider', component: ProviderPageComponent, canActivate: [providerGuard] },
  { path: 'settings', component: SettingsPageComponent },
  { path: 'notifications', component: NotificationsPageComponent },
  { path: 'appointments', component: AppointmentsPageComponent },
  { path: 'provider-appointments', component: ProviderAppointmentsPageComponent },
  { path: 'appointment-reports', component: AppointmentReportsPageComponent, canActivate: [providerGuard] },
  { path: 'admin', component: AdminPageComponent, canActivate: [adminGuard] },
  { path: 'admin/appointments', component: AdminViewAppComponent, canActivate: [adminGuard] },
  { path: 'admin/users', component: UserControlPageComponent, canActivate: [adminGuard] },
  { path: 'admin-appointment-history', component: AdminAppointmentHistoryPageComponent, canActivate: [adminGuard] },
  { path: '**', redirectTo: 'login' },
];
