import { Routes } from '@angular/router';
import { AppComponent } from './app.component';
import { authGuard, guestGuard } from './auth.guard';
import { LoginComponent } from './login.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent, canActivate: [guestGuard] },
  { path: '', component: AppComponent, canActivate: [authGuard] },
  { path: '**', redirectTo: '' }
];
