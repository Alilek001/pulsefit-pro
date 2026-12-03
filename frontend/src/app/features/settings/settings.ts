import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { TrainerApi } from '../../core/trainer-api';

/** Las dos contraseñas nuevas tienen que coincidir. */
function sameAs(control: AbstractControl): ValidationErrors | null {
  const pwd = control.get('password')?.value;
  const confirm = control.get('confirm')?.value;
  return pwd && confirm && pwd !== confirm ? { mismatch: true } : null;
}

@Component({
  selector: 'pf-settings',
  imports: [ReactiveFormsModule],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings {
  private readonly api = inject(TrainerApi);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly user = this.auth.user;
  protected readonly isDemo = environment.demo;

  protected readonly profile = this.fb.group({
    name: [this.auth.user()?.name ?? '', [Validators.required, Validators.maxLength(100)]],
  });
  protected readonly profileMsg = signal<{ ok: boolean; text: string } | null>(null);

  protected readonly password = this.fb.group({
    current: ['', Validators.required],
    password: ['', [Validators.required, Validators.minLength(10), Validators.pattern(/^(?=.*[A-Za-zÀ-ÿ])(?=.*\d).+$/)]],
    confirm: ['', Validators.required],
  }, { validators: sameAs });
  protected readonly passwordMsg = signal<{ ok: boolean; text: string } | null>(null);
  protected readonly saving = signal<'profile' | 'password' | null>(null);

  protected async saveProfile(): Promise<void> {
    if (this.profile.invalid) return this.profile.markAllAsTouched();
    this.saving.set('profile');
    this.profileMsg.set(null);
    try {
      const user = await firstValueFrom(this.api.updateProfile(this.profile.getRawValue().name.trim()));
      this.auth.updateUser({ name: user.name });
      this.profileMsg.set({ ok: true, text: 'Nombre actualizado.' });
    } catch {
      this.profileMsg.set({ ok: false, text: 'No se ha podido guardar.' });
    } finally {
      this.saving.set(null);
    }
  }

  protected async savePassword(): Promise<void> {
    if (this.password.invalid) return this.password.markAllAsTouched();
    const v = this.password.getRawValue();
    this.saving.set('password');
    this.passwordMsg.set(null);
    try {
      await firstValueFrom(this.api.updatePassword(v.current, v.password, v.confirm));
      this.password.reset();
      this.passwordMsg.set({ ok: true, text: 'Contraseña cambiada. Se han cerrado tus otras sesiones.' });
    } catch (e) {
      const err = e as HttpErrorResponse;
      this.passwordMsg.set({
        ok: false,
        text: err.error?.errors?.current_password ? 'La contraseña actual no es correcta.'
          : err.status === 429 ? 'Demasiados intentos. Espera un minuto.'
          : 'No se ha podido cambiar la contraseña.',
      });
    } finally {
      this.saving.set(null);
    }
  }

  protected touched(group: 'password', name: 'current' | 'password' | 'confirm'): boolean {
    const c = this.password.controls[name];
    return c.invalid && c.touched;
  }
}
