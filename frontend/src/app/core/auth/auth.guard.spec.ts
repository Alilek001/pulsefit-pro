import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { authGuard } from './auth.guard';

describe('authGuard', () => {
  function run(token: string | null) {
    localStorage.clear();
    if (token) localStorage.setItem('pf_token', token);
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
    return TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  it('deja pasar con sesión', () => {
    expect(run('abc')).toBe(true);
  });

  it('manda a /login sin sesión', () => {
    const result = run(null) as UrlTree;
    expect(result.toString()).toBe('/login');
  });
});
