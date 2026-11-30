import React, { useState, useMemo, useCallback } from 'react';
import {
    View,
    Pressable,
    Modal,
    FlatList,
    TextInput,
    StyleSheet,
    KeyboardAvoidingView,
    Keyboard,
    Platform,
    Dimensions,
    ActivityIndicator,
    Animated as NativeAnimated,
    Easing as NativeEasing,
    useWindowDimensions,
} from 'react-native';
import BottomSheet, {
    BottomSheetBackdrop,
    BottomSheetBackdropProps,
    BottomSheetFlatList,
    BottomSheetTextInput,
    useBottomSheetTimingConfigs,
} from '@gorhom/bottom-sheet';
import Animated, { Easing, FadeIn, SlideInDown, SlideInLeft, SlideInRight } from 'react-native-reanimated';
import { Text } from './Text';
import { Skeleton } from './Skeleton';
import { GradientButton } from './GradientButton';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { useLanguage } from '@/hooks/useLanguage';
import { useColors } from '@/hooks/useColors';
import { scale } from '@/hooks/useResponsive';
import { CaretLeft, CaretRight, Check, MagnifyingGlass, X } from 'phosphor-react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { fontFamilyForText } from '@/constants/typography';
import { t } from '@/lib/profileDisplay';

export interface MultiSelectOption {
    value: string;
    label: string;
}

interface MultiSelectSheetProps {
    visible: boolean;
    onClose: () => void;
    onConfirm: (values: string[]) => void;
    options: MultiSelectOption[];
    selected: string[];
    title: string;
    maxSelections?: number;
    allowEmptySelection?: boolean;
    searchEnabled?: boolean;
    searchPlaceholder?: string;
    presentation?: 'sheet' | 'drawer';
    /** Opt in to matching horizontal opening/closing transitions. */
    drawerAnimation?: 'default' | 'slide';
    loading?: boolean;
    error?: boolean;
    onRetry?: () => void;
}

const normalizeSearchText = (value: string) =>
    value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

export function MultiSelectSheet({
    visible,
    onClose,
    onConfirm,
    options,
    selected: initialSelected,
    title,
    maxSelections,
    allowEmptySelection = false,
    searchEnabled = true,
    searchPlaceholder = 'Search...',
    presentation,
    drawerAnimation = 'default',
    loading = false,
    error = false,
    onRetry,
}: MultiSelectSheetProps) {
    const { isDark } = useTheme();
    const palette = useColors();
    const { isRTL } = useLanguage();
    const insets = useSafeAreaInsets();
    const [search, setSearch] = useState('');
    const searchFontFamily = fontFamilyForText(search || searchPlaceholder);
    const sheetRef = React.useRef<BottomSheet>(null);
    const searchRef = React.useRef<TextInput>(null);
    const sheetSearchRef = React.useRef<React.ElementRef<typeof BottomSheetTextInput>>(null);
    const [localSelected, setLocalSelected] = useState<string[]>(initialSelected);
    const resolvedPresentation = presentation ?? (searchEnabled ? 'drawer' : 'sheet');
    const isDrawer = resolvedPresentation === 'drawer';
    const isAndroidDrawer = Platform.OS === 'android' && isDrawer;
    const slideDrawer = isDrawer && drawerAnimation === 'slide';
    const reduceMotion = useReducedMotion();
    const { width } = useWindowDimensions();
    const slideOffset = isRTL ? -width : width;
    const slideX = React.useRef(new NativeAnimated.Value(slideOffset)).current;
    const closingRef = React.useRef(false);
    const [closing, setClosing] = useState(false);
    const DrawerTransition = slideDrawer ? NativeAnimated.View : View;
    const DrawerPanel = isAndroidDrawer || slideDrawer ? View : Animated.View;
    React.useEffect(() => {
        if (!visible) {
            slideX.stopAnimation();
            closingRef.current = false;
            setClosing(false);
        }
        return () => slideX.stopAnimation();
    }, [visible, slideX]);

    const openDrawer = () => {
        if (!slideDrawer || closingRef.current) return;
        slideX.setValue(reduceMotion ? 0 : slideOffset);
        NativeAnimated.timing(slideX, {
            toValue: 0,
            duration: reduceMotion ? 0 : 220,
            easing: NativeEasing.bezier(0.32, 0.72, 0, 1),
            useNativeDriver: true,
        }).start();
    };

    // Keep the native Modal mounted until the exit completes. No timeout:
    // interruption/unmount cancels the callback instead of confirming stale data.
    const closeDrawer = (complete: () => void) => {
        if (closingRef.current) return;
        if (!slideDrawer) { complete(); return; }
        closingRef.current = true;
        setClosing(true);
        NativeAnimated.timing(slideX, {
            toValue: reduceMotion ? 0 : slideOffset,
            duration: reduceMotion ? 0 : 220,
            easing: NativeEasing.bezier(0.32, 0.72, 0, 1),
            useNativeDriver: true,
        }).start(({ finished }) => {
            if (finished) complete();
        });
    };
    const DrawerSafeAreaProvider = isAndroidDrawer ? SafeAreaProvider : React.Fragment;
    const DrawerSafeAreaView = isAndroidDrawer ? SafeAreaView : React.Fragment;
    const [keyboardVisible, setKeyboardVisible] = useState(false);
    const hideDrawerDone = Platform.OS === 'ios' && isDrawer && keyboardVisible;
    React.useEffect(() => {
        if (!visible || !isDrawer || Platform.OS !== 'ios') {
            setKeyboardVisible(false);
            return;
        }
        const show = Keyboard.addListener('keyboardWillShow', () => setKeyboardVisible(true));
        const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
        return () => {
            show.remove();
            hide.remove();
        };
    }, [visible, isDrawer]);
    const animationConfigs = useBottomSheetTimingConfigs({
        duration: 220,
        easing: Easing.bezier(0.32, 0.72, 0, 1),
    });
    // Reanimated `entering` starts when the view mounts inside the modal
    // window — effect-driven animations race the window and look stuck.
    const drawerEntering = isRTL
        ? SlideInLeft.duration(220).easing(Easing.bezier(0.32, 0.72, 0, 1))
        : SlideInRight.duration(220).easing(Easing.bezier(0.32, 0.72, 0, 1));

    // Snapshot of the confirmed selection, taken when the drawer opens: those
    // options are pinned to the top so users can review/unselect them without
    // hunting through a long list. A snapshot (not the live selection) keeps
    // rows from jumping around while toggling.
    const [pinned, setPinned] = useState<string[]>([]);
    const selectionSessionRef = React.useRef(false);
    React.useEffect(() => {
        if (!visible) {
            selectionSessionRef.current = false;
            setLocalSelected(initialSelected);
            return;
        }
        // Parent refreshes must not replace an unconfirmed checkbox draft.
        if (selectionSessionRef.current) return;
        selectionSessionRef.current = true;
        setLocalSelected([...initialSelected]);
        setPinned([...initialSelected]);
    }, [visible, initialSelected]);

    const ordered = useMemo(() => {
        if (!isDrawer || pinned.length === 0) return options;
        const pinnedSet = new Set(pinned);
        return [
            ...options.filter((o) => pinnedSet.has(o.value)),
            ...options.filter((o) => !pinnedSet.has(o.value)),
        ];
    }, [options, pinned, isDrawer]);

    const filtered = useMemo(() => {
        if (!search.trim()) return ordered;
        const q = normalizeSearchText(search);
        return ordered.filter(
            (o) =>
                normalizeSearchText(o.label).includes(q) ||
                normalizeSearchText(o.value).includes(q)
        );
    }, [ordered, search]);

    const dismissSearchKeyboard = useCallback(() => {
        searchRef.current?.blur();
        sheetSearchRef.current?.blur();
        Keyboard.dismiss();
    }, []);

    const toggleItem = (value: string) => {
        setLocalSelected((prev) => {
            if (prev.includes(value)) {
                return prev.filter((v) => v !== value);
            }
            if (maxSelections && prev.length >= maxSelections) {
                return prev; // Don't allow more
            }
            return [...prev, value];
        });
        dismissSearchKeyboard();
    };

    const handleDone = () => {
        dismissSearchKeyboard();
        closeDrawer(() => {
            onConfirm(localSelected);
            onClose();
            setSearch('');
        });
    };

    const handleClose = () => {
        dismissSearchKeyboard();
        closeDrawer(() => {
            setLocalSelected(initialSelected); // Reset on cancel
            onClose();
            setSearch('');
        });
    };

    const renderBackdrop = useCallback(
        (props: BottomSheetBackdropProps) => (
            <BottomSheetBackdrop
                {...props}
                appearsOnIndex={0}
                disappearsOnIndex={-1}
                pressBehavior="close"
                opacity={0.4}
            />
        ),
        [],
    );

    const initialLoading = loading && options.length === 0;
    const rowsHeight = options.length * scale(48);
    const contentSheetHeight = Math.max(
        Math.min(
            scale(166) + (searchEnabled ? scale(54) : 0) + insets.bottom + rowsHeight,
            Dimensions.get('window').height * 0.75,
        ),
        scale(240),
    );
    const loadingSheetHeight = Math.min(
        scale(350) + insets.bottom,
        Dimensions.get('window').height * 0.55,
    );
    const sheetHeight = initialLoading ? loadingSheetHeight : contentSheetHeight;
    const previousSheetHeightRef = React.useRef(sheetHeight);
    React.useEffect(() => {
        if (!visible || isDrawer) {
            previousSheetHeightRef.current = sheetHeight;
            return;
        }
        if (previousSheetHeightRef.current === sheetHeight) return;
        previousSheetHeightRef.current = sheetHeight;
        const frame = requestAnimationFrame(() => {
            sheetRef.current?.snapToPosition(sheetHeight, animationConfigs);
        });
        return () => cancelAnimationFrame(frame);
    }, [animationConfigs, isDrawer, sheetHeight, visible]);

    const sheetEmptyState = initialLoading ? (
        <View style={styles.skeletonList} pointerEvents="none">
            {[0, 1, 2].map((index) => (
                <View key={index} style={styles.skeletonRow}>
                    <Skeleton height={scale(16)} width={`${68 - index * 8}%`} borderRadius={scale(6)} />
                    <Skeleton height={scale(20)} width={scale(20)} borderRadius={scale(6)} />
                </View>
            ))}
        </View>
    ) : (
        <View style={styles.loadState}>
            <Text variant="body-sm" align="center" style={{ color: palette.brand.text.muted }}>
                {error
                    ? t('options_load_error', 'Could not load options')
                    : t('no_results_found', 'No results found')}
            </Text>
            {error && onRetry ? (
                <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retryButton}>
                    <Text variant="body-sm" className="font-body-semi" style={{ color: palette.chrome.primary }}>
                        {t('btn_try_again', 'Try again')}
                    </Text>
                </Pressable>
            ) : null}
        </View>
    );

    if (!isDrawer) {
        return (
            <Modal
                visible={visible}
                transparent
                animationType="none"
                statusBarTranslucent
                navigationBarTranslucent
                hardwareAccelerated
                onRequestClose={handleClose}
            >
                <GestureHandlerRootView style={[styles.modalRoot, { direction: isRTL ? 'rtl' : 'ltr' }]}>
                    <BottomSheet
                        ref={sheetRef}
                        snapPoints={[sheetHeight]}
                        index={0}
                        animationConfigs={animationConfigs}
                        enablePanDownToClose
                        enableDynamicSizing={false}
                        onClose={handleClose}
                        backdropComponent={renderBackdrop}
                        backgroundStyle={{ backgroundColor: palette.chrome.common.card }}
                        handleIndicatorStyle={{ backgroundColor: palette.brand.text.muted }}
                        keyboardBehavior="interactive"
                        keyboardBlurBehavior="restore"
                        enableBlurKeyboardOnGesture
                        android_keyboardInputMode="adjustResize"
                    >
                        <View style={styles.header}>
                            <Text variant="body-sm" className="font-body-bold" style={[styles.sheetTitle, { textAlign: 'left' }]}>
                                {title}
                            </Text>
                            <Pressable onPress={handleClose} hitSlop={12}>
                                <X size={scale(20)} color={palette.brand.text.subtitle} weight="bold" />
                            </Pressable>
                        </View>

                        {searchEnabled && (
                            <View style={[styles.searchContainer, { borderBottomColor: palette.brand.bg.border }]}>
                                <MagnifyingGlass size={scale(16)} color={palette.brand.text.muted} weight="regular" />
                                <BottomSheetTextInput
                                    ref={sheetSearchRef}
                                    value={search}
                                    onChangeText={setSearch}
                                    returnKeyType="done"
                                    submitBehavior="blurAndSubmit"
                                    onSubmitEditing={dismissSearchKeyboard}
                                    placeholder={searchPlaceholder}
                                    placeholderTextColor={palette.brand.text.muted}
                                    style={[
                                        styles.searchInput,
                                        {
                                            color: palette.brand.text.body,
                                            fontFamily: searchFontFamily,
                                            textAlign: isRTL ? 'right' : 'left',
                                        },
                                    ]}
                                />
                                {search.length > 0 && (
                                    <Pressable onPress={() => setSearch('')} hitSlop={8}>
                                        <X size={scale(14)} color={palette.brand.text.muted} weight="bold" />
                                    </Pressable>
                                )}
                            </View>
                        )}

                        <BottomSheetFlatList
                            data={filtered}
                            keyExtractor={(item: MultiSelectOption) => item.value}
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="always"
                            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                            initialNumToRender={16}
                            ListEmptyComponent={sheetEmptyState}
                            renderItem={({ item }: { item: MultiSelectOption }) => {
                                const isChecked = localSelected.includes(item.value);
                                const isMaxed = !isChecked && maxSelections
                                    ? localSelected.length >= maxSelections
                                    : false;
                                return (
                                    <Pressable
                                        onPress={() => toggleItem(item.value)}
                                        disabled={isMaxed}
                                        style={[
                                            styles.option,
                                            isMaxed && { opacity: 0.4 },
                                            isChecked && { backgroundColor: palette.chrome.common.primaryTint },
                                        ]}
                                    >
                                        <Text
                                            variant="body"
                                            style={[
                                                styles.optionLabel,
                                                { color: palette.brand.text.body, textAlign: isRTL ? 'right' : 'left' },
                                                isChecked && { color: palette.chrome.primary },
                                            ]}
                                        >
                                            {item.label}
                                        </Text>
                                        <View
                                            style={[
                                                styles.checkbox,
                                                {
                                                    borderColor: isChecked ? palette.chrome.primary : palette.brand.text.muted,
                                                    backgroundColor: isChecked ? palette.chrome.primary : 'transparent',
                                                },
                                            ]}
                                        >
                                            {isChecked && (
                                                <Check size={scale(12)} color={palette.chrome.common.inverseText} weight="bold" style={styles.checkboxCheck} />
                                            )}
                                        </View>
                                    </Pressable>
                                );
                            }}
                        />

                        <View style={[styles.footer, { paddingBottom: insets.bottom + scale(10) }]}>
                            <Text variant="caption" align="center" style={[styles.countText, { color: palette.brand.text.muted }]}>
                                {maxSelections
                                    ? `${localSelected.length}/${maxSelections} ${t('selected', 'selected')}`
                                    : `${localSelected.length} ${t('selected', 'selected')}`}
                            </Text>
                            <GradientButton
                                title={t('done', 'Done')}
                                onPress={handleDone}
                                disabled={loading || error || (!allowEmptySelection && localSelected.length === 0)}
                                widthMode="full"
                                size="compact"
                            />
                        </View>
                    </BottomSheet>
                </GestureHandlerRootView>
            </Modal>
        );
    }

    return (
        <Modal
            visible={visible}
            transparent={slideDrawer || !isAndroidDrawer}
            backdropColor={palette.chrome.common.card}
            animationType={isAndroidDrawer && !slideDrawer ? 'fade' : 'none'}
            onShow={slideDrawer ? openDrawer : undefined}
            statusBarTranslucent
            navigationBarTranslucent
            hardwareAccelerated
            onRequestClose={handleClose}
        >
            <GestureHandlerRootView style={[
                isDrawer ? styles.drawerOverlay : styles.modalRoot,
                { direction: isRTL ? 'rtl' : 'ltr' },
                isAndroidDrawer && !slideDrawer && { backgroundColor: palette.chrome.common.card },
            ]}>
                <DrawerTransition
                    pointerEvents={closing ? 'none' : 'auto'}
                    style={[styles.drawerWrapper, slideDrawer && {
                        backgroundColor: palette.chrome.common.card,
                        transform: [{ translateX: slideX }],
                    }]}
                >
                <DrawerSafeAreaProvider>
                <DrawerSafeAreaView {...(isAndroidDrawer ? { style: styles.drawerWrapper, edges: ['top', 'bottom', 'left', 'right'] as const } : {})}>
                {!isDrawer && (
                    <Animated.View entering={FadeIn.duration(140)} style={styles.backdrop}>
                        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
                    </Animated.View>
                )}
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={isDrawer ? styles.drawerWrapper : styles.sheetWrapper}
                    pointerEvents="box-none"
                >
                    <DrawerPanel
                        {...(isAndroidDrawer || slideDrawer ? {} : { entering: isDrawer
                                ? drawerEntering
                                : SlideInDown.duration(220).easing(Easing.bezier(0.32, 0.72, 0, 1)) })}
                        style={[
                            isDrawer ? styles.drawer : styles.sheet,
                            { backgroundColor: palette.chrome.common.card },
                            // Footer button sits at the same height as the page CTA
                            // Footer already pads scale(10) — matching the page CTA's
                            // safe-bottom + scale(10) exactly
                            isDrawer && {
                                paddingTop: isAndroidDrawer ? 6 : insets.top + 6,
                                paddingBottom: isAndroidDrawer || hideDrawerDone ? 0 : insets.bottom,
                            },
                            !isDrawer && { paddingBottom: insets.bottom + scale(16) },
                        ]}
                    >
                        {!isDrawer && (
                            <View style={styles.handleBar}>
                                <View
                                    style={[
                                        styles.handle,
                                        { backgroundColor: palette.brand.text.muted },
                                    ]}
                                />
                            </View>
                        )}

                        {/* Header: back arrow + centered title */}
                        <View style={[styles.header, isDrawer && styles.drawerHeader]}>
                            {isDrawer && (
                                <Pressable onPress={handleClose} hitSlop={12} style={styles.backButton}>
                                    {isRTL ? (
                                        <CaretRight size={22} color={palette.brand.text.body} weight="bold" />
                                    ) : (
                                        <CaretLeft size={22} color={palette.brand.text.body} weight="bold" />
                                    )}
                                </Pressable>
                            )}
                            <Text
                                variant="body-sm"
                                className="font-body-bold"
                                style={[styles.drawerTitle, !isDrawer && styles.sheetTitle]}
                            >
                                {title}
                            </Text>
                            {isDrawer ? (
                                <View style={styles.headerSpacer} />
                            ) : (
                                <Pressable onPress={handleClose} hitSlop={12}>
                                    <X size={scale(20)} color={palette.brand.text.subtitle} weight="bold" />
                                </Pressable>
                            )}
                        </View>

                        {/* Search */}
                        {searchEnabled && (
                            <View
                                style={[
                                    styles.searchContainer,
                                    { borderBottomColor: palette.brand.bg.border },
                                ]}
                            >
                                <MagnifyingGlass size={scale(16)} color={palette.brand.text.muted} weight="regular" />
                                <TextInput
                                    ref={searchRef}
                                    value={search}
                                    onChangeText={setSearch}
                                    returnKeyType="done"
                                    submitBehavior="blurAndSubmit"
                                    onSubmitEditing={dismissSearchKeyboard}
                                    placeholder={searchPlaceholder}
                                    placeholderTextColor={palette.brand.text.muted}
                                    style={[
                                        styles.searchInput,
                                        {
                                            color: palette.brand.text.body,
                                            fontFamily: searchFontFamily,
                                            textAlign: isRTL ? 'right' : 'left',
                                        },
                                    ]}
                                />
                                {search.length > 0 && (
                                    <Pressable onPress={() => setSearch('')} hitSlop={8}>
                                        <X size={scale(14)} color={palette.brand.text.muted} weight="bold" />
                                    </Pressable>
                                )}
                            </View>
                        )}

                        {/* Options */}
                        <FlatList
                            data={filtered}
                            keyExtractor={(item) => item.value}
                            showsVerticalScrollIndicator={false}
                            style={isDrawer ? styles.drawerList : styles.sheetList}
                            keyboardShouldPersistTaps="always"
                            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                            nestedScrollEnabled
                            initialNumToRender={16}
                            renderItem={({ item }) => {
                                const isChecked = localSelected.includes(item.value);
                                const isMaxed = !isChecked && maxSelections
                                    ? localSelected.length >= maxSelections
                                    : false;

                                return (
                                    <Pressable
                                        onPress={() => toggleItem(item.value)}
                                        disabled={isMaxed}
                                        style={[
                                            styles.option,
                                            isMaxed && { opacity: 0.4 },
                                            isChecked && {
                                                backgroundColor: isDark
                                                    ? palette.chrome.common.primaryTint
                                                    : palette.chrome.common.primaryTint,
                                            },
                                        ]}
                                    >
                                        <Text
                                            variant="body"
                                            style={[
                                                styles.optionLabel,
                                                {
                                                    color: palette.brand.text.body,
                                                    textAlign: isRTL ? 'right' : 'left',
                                                },
                                                isChecked && { color: palette.chrome.primary },
                                            ]}
                                        >
                                            {item.label}
                                        </Text>
                                        <View
                                            style={[
                                                styles.checkbox,
                                                {
                                                    borderColor: isChecked
                                                        ? palette.chrome.primary
                                                        : palette.brand.text.muted,
                                                    backgroundColor: isChecked
                                                        ? palette.chrome.primary
                                                        : 'transparent',
                                                },
                                            ]}
                                        >
                                            {isChecked && (
                                                <Check size={scale(12)} color={palette.chrome.common.inverseText} weight="bold" style={styles.checkboxCheck} />
                                            )}
                                        </View>
                                    </Pressable>
                                );
                            }}
                            ListEmptyComponent={
                                <View style={styles.loadState}>
                                    {loading ? (
                                        <>
                                            <ActivityIndicator color={palette.chrome.primary} />
                                            <Text variant="body-sm" style={{ color: palette.brand.text.muted }}>
                                                {t('options_loading', 'Loading options...')}
                                            </Text>
                                        </>
                                    ) : error ? (
                                        <>
                                            <Text variant="body-sm" align="center" style={{ color: palette.brand.text.muted }}>
                                                {t('options_load_error', 'Could not load options')}
                                            </Text>
                                            {onRetry ? (
                                                <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retryButton}>
                                                    <Text variant="body-sm" className="font-body-semi" style={{ color: palette.chrome.primary }}>
                                                        {t('btn_try_again', 'Try again')}
                                                    </Text>
                                                </Pressable>
                                            ) : null}
                                        </>
                                    ) : (
                                        <Text variant="body-sm" style={{ color: palette.brand.text.muted }}>
                                            {t('no_results_found', 'No results found')}
                                        </Text>
                                    )}
                                </View>
                            }
                        />

                        {/* Selection count + Done button */}
                        <View style={[styles.footer, hideDrawerDone && { paddingBottom: 0 }]}>
                            <Text
                                variant="caption"
                                align="center"
                                style={[styles.countText, { color: palette.brand.text.muted }, hideDrawerDone && { marginBottom: 0 }]}
                            >
                                {maxSelections
                                    ? `${localSelected.length}/${maxSelections} ${t('selected', 'selected')}`
                                    : `${localSelected.length} ${t('selected', 'selected')}`}
                            </Text>
                            {!hideDrawerDone && <GradientButton
                                title={t('done', 'Done')}
                                onPress={handleDone}
                                disabled={loading || error || (!allowEmptySelection && localSelected.length === 0)}
                                widthMode="full"
                                size="compact"
                            />}
                        </View>
                    </DrawerPanel>
                </KeyboardAvoidingView>
                </DrawerSafeAreaView>
                </DrawerSafeAreaProvider>
                </DrawerTransition>
            </GestureHandlerRootView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    loadState: {
        minHeight: scale(160),
        padding: scale(24),
        gap: scale(12),
        alignItems: 'center',
        justifyContent: 'center',
    },
    skeletonList: {
        paddingTop: scale(4),
    },
    skeletonRow: {
        minHeight: scale(48),
        paddingHorizontal: scale(20),
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(12),
    },
    retryButton: {
        minHeight: scale(40),
        paddingHorizontal: scale(16),
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalRoot: {
        flex: 1,
    },
    backdrop: {
        ...StyleSheet.absoluteFill,
        backgroundColor: 'rgba(0,0,0,0.4)',
    },
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'flex-end',
    },
    drawerOverlay: {
        flex: 1,
    },
    sheetWrapper: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    drawerWrapper: {
        flex: 1,
    },
    sheet: {
        borderTopLeftRadius: scale(20),
        borderTopRightRadius: scale(20),
        maxHeight: '85%',
    },
    drawer: {
        flex: 1,
        minHeight: 0,
        paddingBottom: scale(18),
    },
    handleBar: {
        alignItems: 'center',
        paddingTop: scale(10),
        paddingBottom: scale(6),
    },
    handle: {
        width: scale(36),
        height: scale(4),
        borderRadius: scale(2),
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: scale(20),
        paddingVertical: scale(12),
    },
    drawerHeader: {
        alignItems: 'center',
        gap: 8,
        paddingTop: 4,
        paddingBottom: 14,
        paddingHorizontal: 18,
    },
    drawerTitle: {
        flex: 1,
        fontSize: scale(16),
        lineHeight: scale(21),
        textAlign: 'center',
    },
    headerSpacer: {
        width: 34,
    },
    sheetTitle: {
        fontSize: 14,
        lineHeight: 18,
    },
    backButton: {
        width: 34,
        height: 34,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: -8,
        marginTop: -3,
    },
    // Underline style, matching the app's inputs
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: scale(20),
        marginBottom: scale(10),
        paddingHorizontal: scale(6),
        height: scale(44),
        borderBottomWidth: 1,
        gap: scale(8),
    },
    searchInput: {
        flex: 1,
        fontSize: scale(14),
        padding: 0,
    },
    option: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: scale(12),
        minHeight: scale(44),
        paddingHorizontal: scale(20),
        paddingVertical: scale(13),
    },
    optionLabel: {
        flex: 1,
        minWidth: 0,
    },
    drawerList: {
        flex: 1,
    },
    sheetList: {
        flexShrink: 1,
        maxHeight: scale(350),
    },
    // Same size + stroke as the single-select radio
    checkbox: {
        width: scale(20),
        height: scale(20),
        flexShrink: 0,
        borderRadius: scale(6),
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxCheck: {
        transform: [{ translateX: 0.5 }],
    },
    footer: {
        paddingHorizontal: scale(20),
        paddingTop: scale(6),
        paddingBottom: scale(10),
    },
    countText: {
        fontSize: scale(11),
        lineHeight: scale(15),
        marginBottom: scale(8),
    },
});
