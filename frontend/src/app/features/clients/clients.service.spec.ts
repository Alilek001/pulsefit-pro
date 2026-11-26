import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { ClientsService } from './clients.service';

describe('ClientsService', () => {
  let service: ClientsService;
  let backend: HttpTestingController;
  const url = `${environment.apiUrl}/v1/trainer/clients`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ClientsService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('sin búsqueda no envía el parámetro search y devuelve data', () => {
    let names: string[] = [];
    service.list().subscribe((rows) => (names = rows.map((r) => r.name)));
    const req = backend.expectOne(url);
    expect(req.request.params.has('search')).toBe(false);
    req.flush({ data: [{ name: 'Lucía Martín' }] });
    expect(names).toEqual(['Lucía Martín']);
  });

  it('envía la búsqueda sin espacios sobrantes', () => {
    service.list('  luc  ').subscribe();
    const req = backend.expectOne((r) => r.url === url);
    expect(req.request.params.get('search')).toBe('luc');
    req.flush({ data: [] });
  });
});
