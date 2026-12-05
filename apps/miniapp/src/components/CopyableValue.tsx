import { useState } from 'react';
import { Button } from '@telegram-apps/telegram-ui';
import { copyText } from '../lib/clipboard.js';
import { t } from '../i18n/index.js';

/**
 * A long value to keep (a transaction hash, a reference, an address, an ID):
 * selectable, with a button to copy it and, when it has a page (a block
 * explorer, a tracking site), one to open it.
 */
export function CopyableValue({ value, href }: { value: string; href?: string | null | undefined }): React.JSX.Element {
  const [copied, setCopied] = useState(false);
  return (
    <span className="gb-copyable">
      <span className="gb-selectable">{value}</span>
      <span className="gb-copyable-actions">
        <Button
          size="s"
          mode="bezeled"
          onClick={(e) => {
            e.stopPropagation();
            void copyText(value).then((ok) => {
              setCopied(ok);
              if (ok) window.setTimeout(() => setCopied(false), 2000);
            });
          }}
        >
          {copied ? t('common.copied') : t('common.copy')}
        </Button>
        {href && (
          <Button
            size="s"
            mode="plain"
            onClick={(e) => {
              e.stopPropagation();
              window.open(href, '_blank', 'noopener,noreferrer');
            }}
          >
            {t('common.openLink')}
          </Button>
        )}
      </span>
    </span>
  );
}
