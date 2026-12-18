import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  try {
    return await auth.checkSession() || router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url }
    });
  } catch {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url, apiUnavailable: 'true' }
    });
  }
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  try {
    return !(await auth.checkSession()) || router.createUrlTree(['/']);
  } catch {
    return true;
  }
};
