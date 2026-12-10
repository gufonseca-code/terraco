import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { EditorialLinkComponent } from './editorial-link.component';

/**
 * Quiet, functional intra-page handoff link guiding the reader from the end of
 * one section straight to the next concrete section without fake scroll cues.
 */
@Component({
  selector: 'app-section-handoff',
  imports: [EditorialLinkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-ui-label text-ink-muted">
      @if (prompt(); as promptText) {
        <span>{{ promptText }}</span>
      }
      <app-editorial-link
        [label]="label()"
        [sectionJump]="targetId()"
        tone="ink"
        size="md"
        arrow="down"
      />
    </div>
  `,
})
export class SectionHandoffComponent {
  readonly prompt = input<string | null>(null);
  readonly label = input.required<string>();
  readonly targetId = input.required<string>();
}
