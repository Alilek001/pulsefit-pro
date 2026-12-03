import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { TrainerApi } from './trainer-api';

describe('TrainerApi', () => {
  let api: TrainerApi;
  let backend: HttpTestingController;
  const base = `${environment.apiUrl}/v1/trainer`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(TrainerApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('pide los check-ins con el filtro de estado y devuelve data', async () => {
    const result = firstValueFrom(api.checkIns('reviewed'));
    const req = backend.expectOne((r) => r.url === `${base}/check-ins`);
    expect(req.request.params.get('status')).toBe('reviewed');
    req.flush({ data: [] });
    expect(await result).toEqual([]);
  });

  it('crea un programa con POST y lo edita con PUT', () => {
    const input = { name: 'Fuerza', goal: null, description: null, exercises: [{ exercise_id: 1, sets: 5, reps: 5, notes: null }] };
    api.saveProgram(input).subscribe();
    expect(backend.expectOne({ method: 'POST', url: `${base}/programs` }).request.body).toEqual(input);
    api.saveProgram(input, 7).subscribe();
    backend.expectOne({ method: 'PUT', url: `${base}/programs/7` });
  });

  it('marca y desmarca un cobro con POST y DELETE sobre el mismo recurso', () => {
    api.setPaid(3, true).subscribe();
    backend.expectOne({ method: 'POST', url: `${base}/payments/3/paid` });
    api.setPaid(3, false).subscribe();
    backend.expectOne({ method: 'DELETE', url: `${base}/payments/3/paid` });
  });

  it('envía la asignación con los nombres que espera Laravel', () => {
    api.assignProgram(2, 11, [0, 2]).subscribe();
    expect(backend.expectOne(`${base}/programs/2/assignment`).request.body).toEqual({ client_id: 11, days: [0, 2] });
  });
});
