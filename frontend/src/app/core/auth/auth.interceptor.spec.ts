import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  function setup(token: string | null) {
    localStorage.clear();
    if (token) localStorage.setItem('pf_token', token);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  }

  afterEach(() => backend.verify());

  it('añade el token a las peticiones de nuestra API', () => {
    setup('abc');
    http.get(`${environment.apiUrl}/v1/trainer/today`).subscribe();
    const req = backend.expectOne(`${environment.apiUrl}/v1/trainer/today`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc');
    req.flush({});
  });

  it('no envía el token a otros dominios', () => {
    setup('abc');
    http.get('https://otra-web.com/datos').subscribe();
    const req = backend.expectOne('https://otra-web.com/datos');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('cierra la sesión y va al login si la API responde 401', () => {
    setup('caducado');
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    http.get(`${environment.apiUrl}/user`).subscribe({ error: () => {} });
    backend.expectOne(`${environment.apiUrl}/user`).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/login');
  });
});
