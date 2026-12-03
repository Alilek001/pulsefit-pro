import { HttpErrorResponse } from '@angular/common/http';
import { afterNextRender, Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideCalendarDays, LucidePencil, LucidePlus, LucideRotateCw, LucideTrash2, LucideX } from '@lucide/angular';
import { catchError, firstValueFrom, map, of, startWith, Subject, switchMap } from 'rxjs';
import { TrainerApi } from '../../core/trainer-api';
import { Exercise, Program, ProgramInput, WEEKDAYS } from '../../core/trainer.models';
import { Avatar } from '../../shared/avatar';

type View = { status: 'loading' } | { status: 'error' } | { status: 'ready'; programs: Program[] };

/** Programas de entrenamiento: crearlos, editarlos y asignarlos a clientes por días. */
@Component({
  selector: 'pf-programs',
  imports: [ReactiveFormsModule, Avatar, LucidePlus, LucidePencil, LucideTrash2, LucideCalendarDays, LucideRotateCw, LucideX],
  templateUrl: './programs.html',
  styleUrl: './programs.css',
})
export class Programs {
  private readonly api = inject(TrainerApi);
  private readonly fb = inject(NonNullableFormBuilder);
  /** /programas?nuevo=1 abre directamente el editor (botón «Nuevo programa» de Hoy). */
  readonly nuevo = input<string>();

  protected readonly weekdays = WEEKDAYS;
  private readonly reload$ = new Subject<void>();
  protected readonly view = toSignal(
    this.reload$.pipe(
      startWith(undefined),
      switchMap(() => this.api.programs().pipe(
        map((programs): View => ({ status: 'ready', programs })),
        catchError(() => of<View>({ status: 'error' })),
        startWith<View>({ status: 'loading' }),
      )),
    ),
    { initialValue: { status: 'loading' } as View },
  );
  protected readonly exercises = toSignal(this.api.exercises().pipe(catchError(() => of([] as Exercise[]))), { initialValue: [] });
  protected readonly clients = toSignal(this.api.clientOptions().pipe(catchError(() => of([]))), { initialValue: [] });
  protected readonly groups = computed(() => {
    const byGroup = new Map<string, Exercise[]>();
    for (const e of this.exercises()) byGroup.set(e.muscleGroup, [...(byGroup.get(e.muscleGroup) ?? []), e]);
    return [...byGroup.entries()];
  });

  // ---------- Editor ----------
  private readonly editorDialog = viewChild.required<ElementRef<HTMLDialogElement>>('editor');
  protected readonly editing = signal<Program | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    goal: ['', Validators.maxLength(80)],
    description: ['', Validators.maxLength(1000)],
    exercises: this.fb.array([this.exerciseRow()]),
  });
  protected get rows(): FormArray {
    return this.form.controls.exercises;
  }

  constructor() {
    afterNextRender(() => {
      if (this.nuevo()) this.openEditor(null);
    });
  }

  private exerciseRow(values?: { exerciseId: number; sets: number; reps: number; notes: string | null }) {
    return this.fb.group({
      exerciseId: [values?.exerciseId ?? 0, [Validators.required, Validators.min(1)]],
      sets: [values?.sets ?? 3, [Validators.required, Validators.min(1), Validators.max(10)]],
      reps: [values?.reps ?? 10, [Validators.required, Validators.min(1), Validators.max(50)]],
      notes: [values?.notes ?? '', Validators.maxLength(120)],
    });
  }

  protected openEditor(p: Program | null): void {
    this.editing.set(p);
    this.formError.set(null);
    this.rows.clear();
    if (p) {
      this.form.patchValue({ name: p.name, goal: p.goal ?? '', description: p.description ?? '' });
      p.exercises.forEach((e) => this.rows.push(this.exerciseRow(e)));
    } else {
      this.form.reset();
      this.rows.push(this.exerciseRow());
    }
    this.editorDialog().nativeElement.showModal();
  }

  protected addRow(): void {
    if (this.rows.length < 20) this.rows.push(this.exerciseRow());
  }

  protected removeRow(i: number): void {
    if (this.rows.length > 1) this.rows.removeAt(i);
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.formError.set('Revisa los campos marcados: cada ejercicio necesita series y repeticiones.');
      return;
    }
    const v = this.form.getRawValue();
    const input: ProgramInput = {
      name: v.name.trim(),
      goal: v.goal.trim() || null,
      description: v.description.trim() || null,
      exercises: v.exercises.map((e) => ({
        exercise_id: Number(e.exerciseId), sets: Number(e.sets), reps: Number(e.reps), notes: e.notes.trim() || null,
      })),
    };
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.saveProgram(input, this.editing()?.id));
      this.editorDialog().nativeElement.close();
      this.reload$.next();
    } catch (e) {
      this.formError.set((e as HttpErrorResponse).status === 422 ? 'Hay datos no válidos en el programa.' : 'No se ha podido guardar. Inténtalo de nuevo.');
    } finally {
      this.saving.set(false);
    }
  }

  // ---------- Asignar a un cliente ----------
  private readonly assignDialog = viewChild.required<ElementRef<HTMLDialogElement>>('assign');
  protected readonly assigning = signal<Program | null>(null);
  protected readonly assignClient = signal<number>(0);
  protected readonly assignDays = signal<ReadonlySet<number>>(new Set());

  protected openAssign(p: Program): void {
    this.assigning.set(p);
    this.formError.set(null);
    const first = this.clients()[0]?.id ?? 0;
    this.pickClient(first);
    this.assignDialog().nativeElement.showModal();
  }

  protected pickClient(id: number): void {
    this.assignClient.set(Number(id));
    const current = this.assigning()?.assignments.find((a) => a.clientId === Number(id));
    this.assignDays.set(new Set(current?.days ?? []));
  }

  protected toggleDay(d: number): void {
    this.assignDays.update((s) => {
      const next = new Set(s);
      if (next.has(d)) next.delete(d); else next.add(d);
      return next;
    });
  }

  protected async saveAssignment(): Promise<void> {
    const p = this.assigning();
    if (!p || !this.assignClient()) return;
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.assignProgram(p.id, this.assignClient(), [...this.assignDays()].sort()));
      this.assignDialog().nativeElement.close();
      this.reload$.next();
    } catch {
      this.formError.set('No se ha podido guardar la asignación.');
    } finally {
      this.saving.set(false);
    }
  }

  // ---------- Borrar ----------
  private readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('delDlg');
  protected readonly deleting = signal<Program | null>(null);

  protected askDelete(p: Program): void {
    this.deleting.set(p);
    this.deleteDialog().nativeElement.showModal();
  }

  protected async confirmDelete(): Promise<void> {
    const p = this.deleting();
    if (!p) return;
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.deleteProgram(p.id));
      this.deleteDialog().nativeElement.close();
      this.reload$.next();
    } finally {
      this.saving.set(false);
    }
  }

  protected reload(): void {
    this.reload$.next();
  }

  protected daysText(days: number[]): string {
    return days.map((d) => WEEKDAYS[d]).join(' · ');
  }
}
