import assert from 'node:assert/strict';
import { redirectSystemPath } from '../app/+native-intent';

const original = process.env.EXPO_PUBLIC_APP_ENV;
try {
    for (const [env, host, otherHost] of [
        ['prod', 'www.tonikah.com', 'dev.tonikah.com'],
        ['dev', 'dev.tonikah.com', 'www.tonikah.com'],
    ]) {
        process.env.EXPO_PUBLIC_APP_ENV = env;
        for (const initial of [true, false]) {
            for (const path of ['/open', '/open/', `https://${host}/open?returnTo=/settings`]) {
                assert.equal(redirectSystemPath({ path, initial }), '/');
            }
            for (const path of [
                `https://${otherHost}/open`, 'https://example.com/open',
                `https://${host}/open/other`, `https://${host}/apps`,
                'tonikah://memberships', 'com.googleusercontent.apps.example:/oauth',
                '/conversation/example', 'http://[',
            ]) {
                assert.equal(redirectSystemPath({ path, initial }), path);
            }
        }
    }
} finally {
    if (original === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
    else process.env.EXPO_PUBLIC_APP_ENV = original;
}
console.log('PASS app links: cold/warm entry, environment isolation, existing links preserved');
