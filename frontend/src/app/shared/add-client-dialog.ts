import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TrainerApi } from '../core/trainer-api';

/**
 * Ventana para dar de alta un cliente. Se abre desde Hoy y desde Clientes con `open()`.
 * El cliente se crea sin contraseña conocida: entrará cuando reciba la invitación de la app de clientes.
 */
@Component({
  selector: 'pf-add-client-dialog',
  imports: [ReactiveFormsModule],
  template: `
    <dialog #dlg class="pf-dialog" aria-labelledby="add-client-title" (close)="reset()">
      <form class="dialog-body" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <h2 id="add-client-title">Nuevo cliente</h2>
        <p class="sub">Aparecerá en tu lista al momento. Podrás asignarle un programa desde Programas.</p>

        <label class="field">Nombre y apellidos
          <input class="input" formControlName="name" autocomplete="name" [attr.aria-invalid]="invalid('name')" />
          @if (invalid('name')) { <span class="error-text">Escribe su nombre.</span> }
        </label>

        <label class="field">Email
          <input class="input" type="email" formControlName="email" autocomplete="email" [attr.aria-invalid]="invalid('email') || !!serverError()" />
          @if (invalid('email')) { <span class="error-text">Escribe un email válido.</span> }
        </label>

        <div class="two">
          <label class="field">Modalidad
            <select class="input" formControlName="plan">
              <option value="Online">Online</option>
              <option value="Presencial">Presencial</option>
              <option value="Híbrido">Híbrido</option>
            </select>
          </label>
          <label class="field">Cuota mensual (€)
            <input class="input num" type="number" min="0" step="1" formControlName="fee" [attr.aria-invalid]="invalid('fee')" />
            @if (invalid('fee')) { <span class="error-text">Entre 0 y 1.000 €.</span> }
          </label>
        </div>

        @if (serverError(); as err) { <p class="error-text" role="alert">{{ err }}</p> }

        <div class="form-actions">
          <button class="btn btn-ghost" type="button" (click)="dlg.close()">Cancelar</button>
          <button class="btn btn-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Guardando…' : 'Añadir cliente' }}</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } @media (max-width: 520px) { .two { grid-template-columns: 1fr; } }`,
})
export class AddClientDialog {
  private readonly api = inject(TrainerApi);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  readonly created = output<{ id: number; name: string }>();

  protected readonly saving = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    plan: ['Online' as 'Online' | 'Presencial' | 'Híbrido'],
    fee: [79, [Validators.min(0), Validators.max(1000)]],
  });

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  protected invalid(name: 'name' | 'email' | 'fee'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.serverError.set(null);
    try {
      const client = await firstValueFrom(this.api.addClient({
        name: v.name.trim(), email: v.email.trim(), plan_label: v.plan,
        monthly_fee_cents: v.fee === null ? null : Math.round(Number(v.fee) * 100),
      }));
      this.created.emit(client);
      this.dialog().nativeElement.close();
    } catch (e) {
      const err = e as HttpErrorResponse;
      this.serverError.set(err.status === 422 && err.error?.errors?.email
        ? 'Ya hay una cuenta con ese email.'
        : 'No se ha podido guardar. Inténtalo de nuevo.');
    } finally {
      this.saving.set(false);
    }
  }

  protected reset(): void {
    this.form.reset();
    this.serverError.set(null);
  }
}
