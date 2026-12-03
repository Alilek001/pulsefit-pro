import { LucideClipboardCheck, LucideDumbbell, LucideTriangleAlert, LucideWallet } from '@lucide/angular';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { Logo } from '../../shared/logo';

@Component({
  selector: 'pf-login',
  imports: [ReactiveFormsModule, Logo, LucideTriangleAlert, LucideClipboardCheck, LucideDumbbell, LucideWallet],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /**
   * Formulario reactivo: la estructura y las validaciones se definen en TypeScript,
   * no en el HTML. `nonNullable` hace que los valores sean `string` y nunca `null`.
   */
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected readonly isDemo = environment.demo;
  protected readonly demoAccounts = [
    { name: 'Marta', email: 'marta@pulsefit.app', detail: '8 clientes y todos los tipos de aviso' },
    { name: 'Javier', email: 'javier@pulsefit.app', detail: '4 clientes online' },
    { name: 'Laura', email: 'laura@pulsefit.app', detail: 'Recién registrada, sin clientes' },
  ];

  protected readonly sending = signal(false);

  /** En la demo: rellena el formulario con una cuenta y entra. */
  enterAs(email: string): void {
    this.form.setValue({ email, password: 'demo1234' });
    void this.submit();
  }
  protected readonly error = signal<string | null>(null);

  async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // muestra los errores de los campos vacíos
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    try {
      await this.auth.login(email, password);
      // Este panel es para entrenadores. Los clientes tendrán su propia app.
      const role = this.auth.user()?.role;
      if (role !== 'trainer' && role !== 'admin') {
        await this.auth.logout();
        this.error.set('Esta cuenta no es de entrenador. La app para clientes llegará pronto.');
        return;
      }
      await this.router.navigateByUrl('/hoy');
    } catch (e) {
      this.error.set(messageFor(e));
    } finally {
      this.sending.set(false);
    }
  }
}

function messageFor(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 422) return 'El email o la contraseña no son correctos.';
    if (e.status === 429) return 'Demasiados intentos. Espera un minuto y vuelve a probar.';
    if (e.status === 0) return 'No hay conexión con el servidor. Revisa tu internet y vuelve a intentarlo.';
  }
  return 'No se ha podido iniciar sesión. Vuelve a intentarlo en unos minutos.';
}
