import { afterRenderEffect, Component, computed, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { LucideArrowLeft, LucideRotateCw, LucideSend } from '@lucide/angular';
import { catchError, filter, firstValueFrom, map, of, startWith, Subject, switchMap } from 'rxjs';
import { TrainerApi } from '../../core/trainer-api';
import { Conversation, Message } from '../../core/trainer.models';
import { Avatar } from '../../shared/avatar';

type ListView = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rows: Conversation[] };

const time = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });

/** Mensajes con los clientes: lista de conversaciones a la izquierda y el hilo a la derecha. */
@Component({
  selector: 'pf-messages',
  imports: [Avatar, LucideSend, LucideRotateCw, LucideArrowLeft],
  templateUrl: './messages.html',
  styleUrl: './messages.css',
})
export class Messages {
  private readonly api = inject(TrainerApi);
  private readonly router = inject(Router);
  /** /mensajes?cliente=12 abre directamente esa conversación (botones «Escribir» y «Responder»). */
  readonly cliente = input<string>();

  private readonly reloadList$ = new Subject<void>();
  protected readonly list = toSignal(
    this.reloadList$.pipe(
      startWith(undefined),
      switchMap(() => this.api.conversations().pipe(
        map((rows): ListView => ({ status: 'ready', rows })),
        catchError(() => of<ListView>({ status: 'error' })),
      )),
    ),
    { initialValue: { status: 'loading' } as ListView },
  );
  protected readonly rows = computed(() => {
    const l = this.list();
    return l.status === 'ready' ? l.rows : [];
  });

  protected readonly selectedId = signal<number | null>(null);
  protected readonly selected = computed(() => this.rows().find((r) => r.clientId === this.selectedId()) ?? null);

  /** Mensajes del hilo abierto; al cambiar de cliente se pide su hilo (switchMap cancela el anterior). */
  protected readonly thread = signal<Message[] | null>(null);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly sendError = signal(false);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  constructor() {
    effect(() => {
      const fromUrl = Number(this.cliente());
      if (fromUrl) this.selectedId.set(fromUrl);
    });

    toObservable(this.selectedId).pipe(
      filter((id): id is number => id !== null),
      switchMap((id) => this.api.messages(id).pipe(catchError(() => of([] as Message[])), startWith(null))),
      takeUntilDestroyed(),
    ).subscribe((msgs) => {
      this.thread.set(msgs);
      if (msgs) this.markRead(this.selectedId()!);
    });

    // Al llegar mensajes nuevos, baja al final del hilo
    afterRenderEffect(() => {
      this.thread();
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  protected open(id: number): void {
    this.sendError.set(false);
    void this.router.navigate([], { queryParams: { cliente: id }, replaceUrl: true });
    this.selectedId.set(id);
  }

  protected back(): void {
    this.selectedId.set(null);
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    const id = this.selectedId();
    const body = this.draft().trim();
    if (!id || !body || this.sending()) return;
    this.sending.set(true);
    this.sendError.set(false);
    try {
      const msg = await firstValueFrom(this.api.send(id, body));
      this.thread.update((t) => [...(t ?? []), msg]);
      this.draft.set('');
      this.reloadList$.next();
    } catch {
      this.sendError.set(true);
    } finally {
      this.sending.set(false);
    }
  }

  protected onKey(event: KeyboardEvent): void {
    // Enter envía; Mayús+Enter hace salto de línea
    if (event.key === 'Enter' && !event.shiftKey) void this.send(event);
  }

  private markRead(id: number): void {
    // El servidor ya los marca como leídos al abrir el hilo; aquí solo se actualiza el contador visible
    const l = this.list();
    if (l.status === 'ready' && l.rows.some((r) => r.clientId === id && r.unread > 0)) this.reloadList$.next();
  }

  protected reload(): void {
    this.reloadList$.next();
  }

  protected when(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toDateString() === new Date().toDateString() ? time.format(d) : day.format(d);
  }

  protected stamp(iso: string): string {
    const d = new Date(iso);
    return `${day.format(d)}, ${time.format(d)}`;
  }

  protected onInput(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }
}
