import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { supabase } from './supabase.client';

export const authInterceptor: HttpInterceptorFn = (req, next) =>
  from(supabase.auth.getSession()).pipe(
    switchMap(({ data }) => {
      const token = data.session?.access_token;
      const authenticatedRequest = token
        ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
        : req;

      return next(authenticatedRequest).pipe(
        catchError((error: HttpErrorResponse) => {
          if (error.status !== 401 || !token) {
            return throwError(() => error);
          }

          return from(supabase.auth.refreshSession()).pipe(
            switchMap(({ data: refreshedData, error: refreshError }) => {
              const refreshedToken = refreshedData.session?.access_token;
              if (refreshError || !refreshedToken) {
                return throwError(() => refreshError ?? error);
              }

              return next(req.clone({
                setHeaders: { Authorization: `Bearer ${refreshedToken}` },
              }));
            }),
          );
        }),
      );
    }),
  );
