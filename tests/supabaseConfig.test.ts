import test from 'node:test';
import assert from 'node:assert/strict';
import { createViteTestLoader } from './helpers/testEnv.ts';

test('Supabase config evaluation handles missing, template, malformed, and valid values', async (t) => {
  const loader = await createViteTestLoader();
  t.after(async () => {
    await loader.close();
  });

  const { evaluateSupabaseConfig } = await loader.load<typeof import('../src/lib/supabase.ts')>(
    '/src/lib/supabase.ts'
  );

  assert.deepEqual(evaluateSupabaseConfig('', ''), {
    isConfigured: false,
    status: 'missing',
    safeUrl: 'https://placeholder.supabase.co',
    safeKey: 'placeholder',
  });

  assert.equal(
    evaluateSupabaseConfig(
      'https://your-project-id.supabase.co',
      'your-publishable-or-anon-key'
    ).status,
    'template_placeholder'
  );

  assert.equal(
    evaluateSupabaseConfig('not-a-valid-url', 'sb_publishable_12345').status,
    'invalid_url'
  );
  assert.equal(
    evaluateSupabaseConfig('not-a-valid-url', 'sb_publishable_12345').safeUrl,
    'https://placeholder.supabase.co'
  );

  const valid = evaluateSupabaseConfig('  https://abcxyz.supabase.co  ', '  sb_publishable_key_123  ');
  assert.deepEqual(valid, {
    isConfigured: true,
    status: 'configured',
    safeUrl: 'https://abcxyz.supabase.co',
    safeKey: 'sb_publishable_key_123',
  });
});
