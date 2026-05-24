import type { DictationHistoryEntry } from '../../shared/history';

export class HistoryPanel {
  constructor(
    private readonly container: HTMLDivElement,
    private readonly copyText: (text: string) => void
  ) {}

  render(entries: DictationHistoryEntry[]): void {
    if (!entries.length) {
      this.container.replaceChildren(this.emptyState('No saved entries yet.'));
      return;
    }

    const fragment = document.createDocumentFragment();

    for (const entry of entries) {
      fragment.append(this.renderEntry(entry));
    }

    this.container.replaceChildren(fragment);
  }

  renderError(): void {
    this.container.replaceChildren(this.emptyState('Unable to load recent entries.'));
  }

  private renderEntry(entry: DictationHistoryEntry): HTMLElement {
    const item = document.createElement('article');
    item.className = 'history-item';

    const header = document.createElement('div');
    header.className = 'history-item-header';

    const date = document.createElement('time');
    date.dateTime = entry.createdAt;
    date.textContent = this.formatDate(entry.createdAt);

    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.textContent = 'Copy';
    copyButton.addEventListener('click', () => {
      this.copyText(entry.cleanedText);
    });

    const text = document.createElement('p');
    text.className = 'history-text';
    text.textContent = entry.cleanedText;

    header.append(date, copyButton);
    item.append(header, text);

    return item;
  }

  private emptyState(text: string): HTMLParagraphElement {
    const element = document.createElement('p');
    element.className = 'history-empty';
    element.textContent = text;

    return element;
  }

  private formatDate(value: string): string {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    }).format(date);
  }
}
