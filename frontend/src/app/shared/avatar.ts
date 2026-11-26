import { Component, computed, input } from '@angular/core';

const TONES = [
  ['#ECE9FF', '#4F35E8'], ['#DDF3E5', '#157A43'], ['#FCEFD6', '#9A5B00'],
  ['#FBE3E0', '#BE3A31'], ['#E2EEF8', '#215C8C'], ['#F1E6F6', '#7A3A93'],
] as const;

/** Avatar con iniciales. El color sale del id, así cada cliente tiene siempre el mismo. */
@Component({
  selector: 'pf-avatar',
  template: '{{ initials() }}',
  host: {
    class: 'av',
    'aria-hidden': 'true',
    '[style.background]': 'tone()[0]',
    '[style.color]': 'tone()[1]',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
  },
})
export class Avatar {
  readonly id = input.required<number>();
  readonly name = input.required<string>();
  readonly size = input(44);

  protected readonly tone = computed(() => TONES[this.id() % TONES.length]);
  protected readonly initials = computed(() =>
    this.name().split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase(),
  );
}
