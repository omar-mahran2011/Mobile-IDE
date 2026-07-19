import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  ScrollView,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, radii, fonts } from '../theme/tokens';
import { commitFile } from '../github/api';
import { loadToken } from '../services/secureStorage';
import { runCode, isPreviewable } from '../services/runCode';

// `files` is the full list of open tabs; `activeIndex` picks which one is
// showing. Editing state (content, dirty) is lifted to App so switching
// tabs never loses unsaved work.
export default function EditorScreen({
  files,
  activeIndex,
  onSwitchTab,
  onCloseTab,
  onAddTab,
  onUpdateFile,
}) {
  const webviewRef = useRef(null);
  const [webviewReady, setWebviewReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState(null);
  const [panel, setPanel] = useState(null); // null | 'output' | 'preview'
  const [stdin, setStdin] = useState('');

  const file = files[activeIndex];

  // Push the active file's content into the (single, reused) WebView
  // whenever the user switches tabs or the editor first becomes ready.
  useEffect(() => {
    if (webviewReady && file) {
      webviewRef.current?.postMessage(
        JSON.stringify({
          type: 'load',
          payload: { content: file.content, filename: file.name },
        })
      );
      setPanel(null);
      setOutput(null);
      setStdin('');
    }
  }, [activeIndex, webviewReady]);

  const onWebviewMessage = useCallback(
    (event) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data);
        if (msg.type === 'booted' || msg.type === 'ready') {
          setWebviewReady(true);
        } else if (msg.type === 'change') {
          onUpdateFile(activeIndex, { content: msg.payload, dirty: true });
        }
      } catch (e) {
        // Swallow malformed bridge messages rather than crashing the editor.
      }
    },
    [activeIndex, onUpdateFile]
  );

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const token = await loadToken();
      const result = await commitFile(
        token,
        file.owner,
        file.repo,
        file.path,
        file.content,
        file.sha,
        `تحديث ${file.name} من محرر الموبايل`
      );
      onUpdateFile(activeIndex, { sha: result.sha, dirty: false });
    } catch (e) {
      setSaveError('فشل الحفظ — تأكد من الاتصال وحاول تاني.');
    } finally {
      setSaving(false);
    }
  };

  const executeRun = async () => {
    setRunning(true);
    setOutput(null);
    try {
      const result = await runCode(file.name, file.content, stdin);
      setOutput(result);
    } catch (e) {
      setOutput({ error: e.message });
    } finally {
      setRunning(false);
    }
  };

  const handleRun = async () => {
    if (isPreviewable(file.name)) {
      setPanel('preview');
      return;
    }
    setPanel('output');
    await executeRun();
  };

  if (!file) return null;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      {/* Tab strip — horizontally scrollable, one folded-paper tab per open file */}
      <ScrollView horizontal style={styles.tabStrip} showsHorizontalScrollIndicator={false}>
        {files.map((f, i) => (
          <Pressable
            key={`${f.owner}/${f.repo}/${f.path}`}
            style={[styles.tab, i === activeIndex && styles.tabActive]}
            onPress={() => onSwitchTab(i)}
          >
            <View style={[styles.tabDot, f.dirty && styles.tabDotDirty]} />
            <Text style={styles.tabLabel}>{f.name}</Text>
            <Pressable hitSlop={8} onPress={() => onCloseTab(i)}>
              <Text style={styles.tabClose}>×</Text>
            </Pressable>
          </Pressable>
        ))}
        <Pressable style={styles.addTab} onPress={onAddTab}>
          <Text style={styles.addTabLabel}>+</Text>
        </Pressable>
      </ScrollView>

      {/* The editing surface itself — a single WebView reused across tabs */}
      <View style={styles.editorContainer}>
        <WebView
          ref={webviewRef}
          originWhitelist={['*']}
          source={require('../editor/editor.html')}
          onMessage={onWebviewMessage}
          onLoadEnd={() => setWebviewReady(true)}
          javaScriptEnabled
          style={styles.webview}
          keyboardDisplayRequiresUserAction={false}
        />
        {!webviewReady && (
          <View style={styles.loadingOverlay}>
            <Text style={styles.loadingText}>جاري تجهيز المحرر…</Text>
          </View>
        )}
      </View>

      {panel === 'output' && (
        <View style={styles.outputPanel}>
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle}>الناتج</Text>
            <Pressable onPress={() => setPanel(null)}>
              <Text style={styles.linkClose}>إغلاق</Text>
            </Pressable>
          </View>
          <View style={styles.stdinRow}>
            <TextInput
              style={styles.stdinInput}
              placeholder="مدخلات قبل التشغيل (سطر لكل input)"
              placeholderTextColor={colors.textFaint}
              value={stdin}
              onChangeText={setStdin}
              multiline
            />
            <Pressable style={styles.stdinRun} onPress={executeRun} disabled={running}>
              <Text style={styles.stdinRunLabel}>▶</Text>
            </Pressable>
          </View>
          {running ? (
            <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.md }} />
          ) : (
            <ScrollView style={styles.outputScroll}>
              {output?.error && <Text style={styles.outputError}>{output.error}</Text>}
              {output?.stdout ? <Text style={styles.outputText}>{output.stdout}</Text> : null}
              {output?.stderr ? <Text style={styles.outputError}>{output.stderr}</Text> : null}
              {output && !output.error && !output.stdout && !output.stderr && (
                <Text style={styles.outputFaint}>مفيش ناتج (exit code {output.exitCode})</Text>
              )}
            </ScrollView>
          )}
        </View>
      )}

      {panel === 'preview' && (
        <View style={styles.previewPanel}>
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle}>معاينة</Text>
            <Pressable onPress={() => setPanel(null)}>
              <Text style={styles.linkClose}>إغلاق</Text>
            </Pressable>
          </View>
          <WebView originWhitelist={['*']} source={{ html: file.content }} style={styles.previewWebview} />
        </View>
      )}

      {/* Action bar — the lantern-glow run button is the signature element */}
      <View style={styles.actionBar}>
        <Pressable style={styles.saveButton} onPress={handleSave} disabled={!file.dirty || saving}>
          <Text style={[styles.saveLabel, !file.dirty && styles.saveLabelDisabled]}>
            {saving ? 'جاري الحفظ…' : file.dirty ? 'حفظ التعديلات' : 'محفوظ'}
          </Text>
        </Pressable>

        <Pressable style={styles.runButton} onPress={handleRun} disabled={running}>
          <View style={styles.runGlow} />
          <Text style={styles.runLabel}>{running ? 'بيشتغل…' : '▶  تشغيل'}</Text>
        </Pressable>
      </View>
      {saveError && <Text style={styles.saveError}>{saveError}</Text>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  tabStrip: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopLeftRadius: radii.md,
    borderTopRightRadius: radii.md,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginRight: spacing.xs,
    gap: spacing.xs,
  },
  tabActive: {
    borderBottomColor: colors.accent,
  },
  tabDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.textFaint,
  },
  tabDotDirty: {
    backgroundColor: colors.accent,
  },
  tabLabel: {
    color: colors.textPrimary,
    fontFamily: fonts.code,
    fontSize: 13,
  },
  tabClose: {
    color: colors.textFaint,
    fontSize: 15,
    marginLeft: spacing.xs,
  },
  addTab: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  addTabLabel: {
    color: colors.accent,
    fontSize: 18,
    fontFamily: fonts.ui,
  },
  editorContainer: {
    flex: 1,
  },
  webview: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: colors.textSecondary,
    fontFamily: fonts.uiRegular,
    fontSize: 14,
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  saveButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  saveLabel: {
    color: colors.textPrimary,
    fontFamily: fonts.ui,
    fontSize: 13,
  },
  saveLabelDisabled: {
    color: colors.textFaint,
  },
  runButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.run,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: colors.run,
        shadowOpacity: 0.5,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 0 },
      },
      android: { elevation: 4 },
    }),
  },
  runGlow: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.15)',
    left: -10,
  },
  runLabel: {
    color: '#0F1419',
    fontFamily: fonts.ui,
    fontSize: 14,
  },
  saveError: {
    color: colors.danger,
    fontFamily: fonts.uiRegular,
    fontSize: 12,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surface,
  },
  outputPanel: {
    maxHeight: '40%',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  previewPanel: {
    height: '45%',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  previewWebview: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  panelTitle: {
    color: colors.textPrimary,
    fontFamily: fonts.ui,
    fontSize: 13,
  },
  linkClose: {
    color: colors.accent,
    fontFamily: fonts.uiRegular,
    fontSize: 13,
  },
  outputScroll: {
    padding: spacing.md,
  },
  stdinRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    alignItems: 'flex-start',
  },
  stdinInput: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    fontFamily: fonts.code,
    fontSize: 12,
    maxHeight: 70,
  },
  stdinRun: {
    backgroundColor: colors.run,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 38,
  },
  stdinRunLabel: {
    color: '#0F1419',
    fontSize: 14,
  },
  outputText: {
    color: colors.textPrimary,
    fontFamily: fonts.code,
    fontSize: 13,
    lineHeight: 20,
  },
  outputError: {
    color: colors.danger,
    fontFamily: fonts.code,
    fontSize: 13,
    lineHeight: 20,
  },
  outputFaint: {
    color: colors.textFaint,
    fontFamily: fonts.uiRegular,
    fontSize: 13,
  },
});
