import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/ui/Text';
import { GradientButton } from '@/components/ui/GradientButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ProfileSetupHeader } from '@/components/ui/ProfileSetupHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorText } from '@/components/ui/FormField';
import { useTheme } from '@/hooks/useTheme';
import { scale } from '@/hooks/useResponsive';
import { ProfileSetupTokens } from '@/constants/uiTokens';
import { profileService } from '@/lib/profileService';
import { useProfileSetupField } from '@/hooks/useProfileSetupField';
import { useProfileSetupStore } from '@/store/profileSetupStore';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/hooks/useToast';
import { LocateFixed, MapPinOff } from '@/components/ui/icons/PhosphorCompat';

type LocationRecovery =
    | 'permission_denied'
    | 'services_disabled'
    | 'location_unavailable'
    | 'network_error'
    | 'service_unavailable'
    | 'resolve_failed';

type PlaceDetails = {
    place_id?: string;
    city?: string;
    state?: string;
    country?: string;
    countryCode?: string;
    lat?: number;
    lng?: number;
};

function normalizeLanguage(language: string) {
    return language.split('-')[0]?.trim() || 'en';
}

function formatCountryForLocale(
    countryCode: string,
    fallback: string,
    locale: string,
    t: (key: string, options?: Record<string, unknown>) => string,
) {
    const normalizedCode = countryCode.trim().toUpperCase();
    const countryKey = /^[A-Z]{2}$/.test(normalizedCode) ? `countries:c_${normalizedCode.toLowerCase()}` : '';

    if (countryKey) {
        const translated = t(countryKey, { defaultValue: '' });
        if (translated && translated !== countryKey) return translated;
    }

    if (/^[A-Z]{2}$/.test(normalizedCode)) {
        try {
            const displayNames = new (Intl as any).DisplayNames([locale], { type: 'region' });
            return displayNames.of(normalizedCode) || fallback || normalizedCode;
        } catch {
            return fallback || normalizedCode;
        }
    }

    return fallback || countryCode;
}

function buildLocationLabel(city: string, state: string, country: string) {
    return [city, state, country].filter(Boolean).join(', ');
}

function hasResolvedLocation(details: PlaceDetails | undefined) {
    if (!details) return false;
    const lat = Number(details.lat);
    const lng = Number(details.lng);

    return Boolean(
        details.place_id &&
        details.city?.trim() &&
        details.countryCode?.trim().match(/^[A-Z]{2}$/i) &&
        Number.isFinite(lat) &&
        Number.isFinite(lng),
    );
}

async function withLocationTimeout<T>(promise: Promise<T>, timeoutMs = 12000): Promise<T> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('location_timeout')), timeoutMs);
    });

    try {
        return await Promise.race([promise, timeout]);
    } finally {
        if (timeoutId) clearTimeout(timeoutId);
    }
}

export default function Step8() {
    const { t, i18n } = useTranslation(['common', 'countries']);
    const { isDark } = useTheme();
    const { setProfileData, profileData } = useProfileSetupStore();
    const placesSearchLanguage = useMemo(() => normalizeLanguage(i18n.language), [i18n.language]);
    const displayLocale = placesSearchLanguage;

    const [city, setCity] = useProfileSetupField<string>('location.city', profileData.current_location?.city || '');
    const [countryCode, setCountryCode] = useProfileSetupField<string>('location.countryCode', profileData.current_location?.country || '');
    const [countryDisplay, setCountryDisplay] = useProfileSetupField<string>('location.countryDisplay', '');
    const [stateName, setStateName] = useProfileSetupField<string>('location.stateName', profileData.current_location?.state || '');
    const [placeId, setPlaceId] = useProfileSetupField<string>('location.placeId', profileData.current_location?.place_id || '');
    const [geo, setGeo] = useProfileSetupField<{ lat: number; lng: number } | null>('location.geo',
        profileData.current_location?.geo?.coordinates?.length === 2
            ? { lng: profileData.current_location.geo.coordinates[0], lat: profileData.current_location.geo.coordinates[1] }
            : null);

    const [detectingLocation, setDetectingLocation] = useState(false);
    const [permissionCanAskAgain, setPermissionCanAskAgain] = useState(false);
    const [locationRecovery, setLocationRecovery] = useState<LocationRecovery | null>(null);
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const selectedCountryDisplay = countryDisplay || formatCountryForLocale(countryCode, countryCode, displayLocale, t);
    const currentLocationValue = city
        ? buildLocationLabel(city, '', selectedCountryDisplay)
        : t('current_location', { defaultValue: 'Current location' });

    const applyLocationDetails = useCallback((details: PlaceDetails) => {
        const nextCountryCode = (details.countryCode || '').trim().toUpperCase();
        const nextCity = (details.city || '').trim();
        const nextState = (details.state || '').trim();
        const nextCountryDisplay = formatCountryForLocale(nextCountryCode, details.country || '', displayLocale, t);
        const nextLat = Number(details.lat);
        const nextLng = Number(details.lng);

        setCity(nextCity);
        setStateName(nextState);
        setCountryCode(nextCountryCode);
        setCountryDisplay(nextCountryDisplay);
        setPlaceId(details.place_id || '');
        setGeo(Number.isFinite(nextLat) && Number.isFinite(nextLng) ? { lat: nextLat, lng: nextLng } : null);
        setErrors((current) => ({ ...current, city: '' }));
    }, [displayLocale, t]);

    const focused = useRef(false);
    const visit = useRef(0);
    const pending = useRef(false);
    const startOnFocus = useRef<() => void>(() => {});
    const waitingForSettings = useRef(false);
    const settingsRecheckQueued = useRef(false);
    const recheckSettings = useRef<() => void>(() => {});

    const detectCurrentLocation = async (mode: 'auto' | 'manual' | 'retry' | 'settings' = 'manual') => {
        if (!focused.current || pending.current) return;
        pending.current = true;
        const requestVisit = visit.current;
        const sessionId = useProfileSetupStore.getState().sessionId;
        const isCurrent = () => focused.current && visit.current === requestVisit
            && useProfileSetupStore.getState().sessionId === sessionId;
        setDetectingLocation(true);
        setErrors((current) => ({ ...current, city: '' }));
        try {
            let permission = await Location.getForegroundPermissionsAsync();
            if (!isCurrent()) return;
            // Automatic entry may ask once for an undecided permission, never re-prompt a denial.
            if (permission.status !== Location.PermissionStatus.GRANTED && permission.canAskAgain
                && (mode !== 'auto' || permission.status === Location.PermissionStatus.UNDETERMINED)) {
                permission = await Location.requestForegroundPermissionsAsync();
                if (!isCurrent()) return;
            }
            if (permission.status !== Location.PermissionStatus.GRANTED) {
                setPermissionCanAskAgain(permission.canAskAgain);
                setLocationRecovery('permission_denied');
                if (mode === 'settings' && !permission.canAskAgain) {
                    waitingForSettings.current = true;
                    await Linking.openSettings();
                }
                return;
            }

            let servicesEnabled = await Location.hasServicesEnabledAsync();
            if (!isCurrent()) return;
            if (!servicesEnabled && (mode === 'settings' || mode === 'retry')) {
                setLocationRecovery('services_disabled');
                if (Platform.OS !== 'android') {
                    waitingForSettings.current = true;
                    await Linking.openSettings();
                    return;
                }
                try {
                    await Location.enableNetworkProviderAsync();
                } catch {
                    return; // Keep the recovery UI when the native prompt is declined.
                }
                if (!isCurrent()) return;
                servicesEnabled = await Location.hasServicesEnabledAsync();
                if (!isCurrent()) return;
            }
            if (!servicesEnabled) {
                setLocationRecovery('services_disabled');
                return;
            }

            let position: Location.LocationObject | null = null;
            try {
                position = await withLocationTimeout(
                    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
                );
            } catch {
                if (!isCurrent()) return;
                position = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000, requiredAccuracy: 5000 });
            }
            if (!isCurrent()) return;
            if (!position) {
                setLocationRecovery('location_unavailable');
                return;
            }
            const res = await profileService.fetchPlaceReverse(position.coords.latitude, position.coords.longitude, 'en');
            if (!isCurrent()) return;
            if (res.success && hasResolvedLocation(res.data)) {
                applyLocationDetails(res.data);
                setLocationRecovery(null);
            } else {
                setLocationRecovery(res.message === 'network_error' ? 'network_error'
                    : res.status === 404 || res.message === 'invalid_json' ? 'service_unavailable' : 'resolve_failed');
            }
        } catch {
            waitingForSettings.current = false;
            if (isCurrent()) setLocationRecovery('location_unavailable');
        } finally {
            pending.current = false;
            if (isCurrent()) setDetectingLocation(false);
            if (focused.current && settingsRecheckQueued.current) {
                settingsRecheckQueued.current = false;
                recheckSettings.current();
            } else if (focused.current && visit.current !== requestVisit) {
                // A new visit waits for any old native request to settle before starting its own.
                setDetectingLocation(false);
                startOnFocus.current();
            }
        }
    };

    startOnFocus.current = () => {
        const hasLocation = Boolean(placeId && city.trim() && /^[A-Z]{2}$/.test(countryCode)
            && geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng));
        if (!hasLocation) void detectCurrentLocation('auto');
    };

    recheckSettings.current = () => { void detectCurrentLocation('auto'); };

    useFocusEffect(useCallback(() => {
        focused.current = true;
        const currentVisit = ++visit.current;
        let previousAppState = AppState.currentState;
        const subscription = AppState.addEventListener('change', nextState => {
            const returned = nextState === 'active' && previousAppState !== 'active';
            previousAppState = nextState;
            if (!returned || !waitingForSettings.current || !focused.current) return;
            waitingForSettings.current = false;
            if (pending.current) settingsRecheckQueued.current = true;
            else recheckSettings.current();
        });
        setDetectingLocation(pending.current);
        // Deferral avoids duplicate native prompts during effect replay.
        void Promise.resolve().then(() => {
            if (focused.current && visit.current === currentVisit) startOnFocus.current();
        });
        return () => {
            focused.current = false;
            visit.current++;
            waitingForSettings.current = false;
            settingsRecheckQueued.current = false;
            subscription.remove();
        };
    }, []));

    const recoveryActionLabel = locationRecovery === 'permission_denied'
        ? permissionCanAskAgain ? t('allow_location') : t('open_settings')
        : locationRecovery === 'services_disabled' ? t('enable_location') : t('btn_try_again');
    const recoverLocation = () => detectCurrentLocation(
        locationRecovery === 'permission_denied' ? 'settings' : 'retry',
    );

    const recoveryMessage = locationRecovery
        ? t(
            locationRecovery === 'permission_denied'
                ? 'common:location_permission_required'
                : locationRecovery === 'services_disabled'
                    ? 'common:device_location_services_disabled'
                    : locationRecovery === 'network_error'
                        ? 'common:location_backend_network_error'
                        : locationRecovery === 'service_unavailable'
                            ? 'common:location_backend_unavailable'
                            : locationRecovery === 'resolve_failed'
                                ? 'common:location_resolve_failed'
                                : 'common:device_location_unavailable',
            { defaultValue: 'Could not verify your current location. Please try again.' },
        )
        : '';

    const validate = (): boolean => {
        const e: Record<string, string> = {};
        const hasValidGeo = Boolean(
            geo &&
            Number.isFinite(geo.lng) &&
            Number.isFinite(geo.lat),
        );

        if (!placeId || !city || !/^[A-Z]{2}$/.test(countryCode) || !hasValidGeo) {
            e.city = t('current_location_required', { defaultValue: 'Please use current location to fill your city, state, and country.' });
        }

        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;
        const session = useProfileSetupStore.getState();
        if (session.saving) return;
        session.setSaving(true);
        setLoading(true);
        try {
            const payload = {
                current_location: {
                    place_id: placeId,
                    country: countryCode.toUpperCase(),
                    ...(stateName ? { state: stateName } : {}),
                    city,
                    geo: {
                        type: 'Point',
                        coordinates: [
                            Number.isFinite(geo?.lng) ? geo?.lng : 0,
                            Number.isFinite(geo?.lat) ? geo?.lat : 0,
                        ],
                    },
                },
            };
            const res = await profileService.updateProfile(payload);
            if (useProfileSetupStore.getState().sessionId !== session.sessionId) return;
            if (res.success) {
                setProfileData(payload);
                // Keep the cached /me user in sync so reload resumes correctly
                useAuthStore.getState().refreshUser().catch(() => { });
                router.push('/(profile-setup)/step9');
            } else {
                toast.show(res.message || t('server_error_default', { defaultValue: 'Failed to update' }), 'error');
            }
        } catch {
            toast.show(t('network_error', { defaultValue: 'Network error' }), 'error');
        } finally {
            if (useProfileSetupStore.getState().sessionId === session.sessionId) session.setSaving(false);
            setLoading(false);
        }
    };

    return (
        <SafeAreaView className="flex-1 bg-brand-bg-primary">
            <ProgressBar currentStep={8} />
            <KeyboardAwareScrollView
                style={{ flex: 1 }}
                contentContainerStyle={ProfileSetupTokens.scrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                bottomOffset={scale(100)}
            >
                    <ProfileSetupHeader
                        step={8}
                        title={t('location_title', { defaultValue: 'Current location' })}
                        subtitle={t('current_location_required', { defaultValue: 'Please use current location to fill your city, state, and country.' })}
                    />

                    {locationRecovery ? (
                        <EmptyState
                            style={styles.recovery}
                            icon={<MapPinOff size={scale(30)} color="#F34B6F" />}
                            title={t('location_title', { defaultValue: 'Current location' })}
                            description={recoveryMessage}
                            actions={[{
                                label: recoveryActionLabel,
                                onPress: recoverLocation,
                                disabled: detectingLocation,
                                loading: detectingLocation,
                            }]}
                        />
                    ) : (
                        <Pressable
                            onPress={() => void detectCurrentLocation('manual')}
                            disabled={detectingLocation}
                            style={[
                                styles.locationButton,
                                {
                                    borderBottomColor: errors.city ? '#EF4444' : isDark ? '#303033' : '#EEEEEE',
                                    opacity: detectingLocation ? 0.65 : 1,
                                },
                            ]}
                        >
                            <Text
                                variant="body-sm"
                                numberOfLines={2}
                                style={{
                                    color: city ? (isDark ? '#E5E5E7' : '#201B15') : (isDark ? '#B0B0B5' : '#5C5348'),
                                    flex: 1,
                                }}
                            >
                                {currentLocationValue}
                            </Text>
                            {detectingLocation ? (
                                <ActivityIndicator color="#F34B6F" />
                            ) : (
                                <LocateFixed size={scale(18)} color="#F34B6F" />
                            )}
                        </Pressable>
                    )}
                    {errors.city ? <ErrorText text={errors.city} /> : null}
            </KeyboardAwareScrollView>

            <View style={styles.footer}><GradientButton title={t('continue', { defaultValue: 'Continue' })} onPress={handleSubmit} loading={loading} disabled={loading || detectingLocation} widthMode="full" height={40} textSize={15} /></View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    footer: { padding: scale(20), paddingBottom: scale(10) },
    recovery: {
        paddingTop: scale(12),
        paddingBottom: scale(24),
    },
    // Underline style, matching the app's inputs
    locationButton: {
        minHeight: scale(48),
        borderBottomWidth: 1,
        backgroundColor: 'transparent',
        paddingHorizontal: scale(6),
        marginBottom: scale(16),
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(10),
    },
});
