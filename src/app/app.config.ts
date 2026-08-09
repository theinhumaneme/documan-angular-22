import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { providePrimeNG } from 'primeng/config';

import { routes } from './app.routes';
import { bearerInterceptor } from './auth';
import { Cyanotype } from './theme';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      // Route params and query params are the address, so components read
      // them as inputs.
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
    ),
    // The interceptor attaches the Clerk token to /api/v1 calls and leaves every
    // other request alone — see auth.ts.
    provideHttpClient(withFetch(), withInterceptors([bearerInterceptor])),
    providePrimeNG({
      theme: {
        preset: Cyanotype,
        options: {
          // The design is a single light plate. There is no dark variant to
          // switch to, so the media-query default must not apply one.
          darkModeSelector: false,
          cssLayer: { name: 'primeng', order: 'theme, base, primeng, app' },
        },
      },
      ripple: false,
    }),
  ],
};
