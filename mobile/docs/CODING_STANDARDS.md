# GenAlpha OMR Mobile Companion — Coding Standards

## 1. Strict Design Tokens Rule

Never hardcode any color, font size, margin, padding, or border-radius values in components.
Always consume values from the design system tokens (`@/theme`).

```tsx
// ✗ INCORRECT
const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    padding: 16,
  }
});

// ✓ CORRECT
import { RADIUS, COMPONENT_PADDING } from '@/theme';
import { useTheme } from '@/providers/ThemeProvider';

function Component() {
  const { colors } = useTheme();
  
  return (
    <View style={{
      backgroundColor: colors.surface,
      borderRadius: RADIUS.md,
      paddingVertical: COMPONENT_PADDING.card.vertical,
      paddingHorizontal: COMPONENT_PADDING.card.horizontal,
    }} />
  );
}
```

---

## 2. Touch Target Compliancy

Every pressable component (buttons, touchable links, icon triggers) must have a minimum touch target size of **48dp x 48dp** (or at least 44dp on iOS).
Use the standard components `Button` or `IconButton` which handle this automatically.

---

## 3. Logger Trace Requirements

Do not write raw `console.log()` statements.
Always create a module-specific logger instance and write structured levels:
```tsx
import { logger } from '@/utils/logger';

const log = logger.create('SyncService');

log.info('Syncing results packages...');
log.debug('Payload structure details', payload);
log.error('Upload request failed', error);
```

---

## 4. SQLite Queries Isolation

Never run direct raw SQL query statements in screen files.
Always isolate SQL execution to structured repository classes that extend `BaseRepository`.
```tsx
import { BaseRepository } from '@/database/repositories/BaseRepository';

export class ResultRepository extends BaseRepository {
  async saveResult(id: string, score: number) {
    await this.execute('INSERT INTO results (id, score) VALUES (?, ?)', [id, score]);
  }
}
```
