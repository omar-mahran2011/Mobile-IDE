import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, radii, fonts } from '../theme/tokens';
import { listRepos, listContents, getFileContent, commitFile } from '../github/api';
import { saveToken, loadToken, clearToken } from '../services/secureStorage';

// Screen states, in order of a first-time user's journey.
const STAGE = { TOKEN: 'token', REPOS: 'repos', BROWSE: 'browse' };

export default function GithubScreen({ onOpenFile, onClose }) {
  const [stage, setStage] = useState(STAGE.TOKEN);
  const [token, setToken] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [repos, setRepos] = useState([]);
  const [repo, setRepo] = useState(null); // { owner, name, defaultBranch }
  const [path, setPath] = useState('');
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [creating, setCreating] = useState(false);

  // Try to skip the token screen if one was saved from a previous session.
  useEffect(() => {
    (async () => {
      const saved = await loadToken();
      if (saved) {
        setToken(saved);
        await fetchRepos(saved);
      }
    })();
  }, []);

  const fetchRepos = async (activeToken) => {
    setLoading(true);
    setError(null);
    try {
      const list = await listRepos(activeToken);
      setRepos(list);
      setStage(STAGE.REPOS);
    } catch (e) {
      setError('التوكن غلط أو مفيهوش صلاحية repo. تأكد وجرب تاني.');
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    if (!tokenInput.trim()) return;
    await saveToken(tokenInput.trim());
    setToken(tokenInput.trim());
    await fetchRepos(tokenInput.trim());
  };

  const openRepo = async (r) => {
    setRepo(r);
    setPath('');
    await loadFolder(r, '');
  };

  const loadFolder = async (activeRepo, folderPath) => {
    setLoading(true);
    setError(null);
    try {
      const items = await listContents(token, activeRepo.owner, activeRepo.name, folderPath);
      setEntries(items);
      setPath(folderPath);
      setStage(STAGE.BROWSE);
    } catch (e) {
      setError('مقدرش أفتح المجلد ده.');
    } finally {
      setLoading(false);
    }
  };

  const handleEntryPress = async (entry) => {
    if (entry.type === 'dir') {
      await loadFolder(repo, entry.path);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { content, sha } = await getFileContent(token, repo.owner, repo.name, entry.path);
      onOpenFile({
        owner: repo.owner,
        repo: repo.name,
        path: entry.path,
        name: entry.name,
        content,
        sha,
      });
    } catch (e) {
      setError('مقدرش أفتح الملف ده.');
    } finally {
      setLoading(false);
    }
  };

  const goUp = () => {
    const parent = path.split('/').slice(0, -1).join('/');
    loadFolder(repo, parent);
  };

  const handleCreateFile = async () => {
    const name = newFileName.trim();
    if (!name) return;
    const fullPath = path ? `${path}/${name}` : name;
    setCreating(true);
    setError(null);
    try {
      const result = await commitFile(token, repo.owner, repo.name, fullPath, '', undefined, `إنشاء ${name}`);
      onOpenFile({
        owner: repo.owner,
        repo: repo.name,
        path: fullPath,
        name,
        content: '',
        sha: result.sha,
      });
      setCreatingFile(false);
      setNewFileName('');
    } catch (e) {
      setError('مقدرش أعمل الملف — تأكد إن الاسم مش مستخدم قبل كده.');
    } finally {
      setCreating(false);
    }
  };

  const handleDisconnect = async () => {
    await clearToken();
    setToken('');
    setRepos([]);
    setRepo(null);
    setStage(STAGE.TOKEN);
  };

  if (stage === STAGE.TOKEN) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>اتصال بـ GitHub</Text>
          {onClose && (
            <Pressable onPress={onClose}>
              <Text style={styles.linkAction}>إلغاء</Text>
            </Pressable>
          )}
        </View>
        <View style={styles.centerPad}>
          <Text style={styles.subtitle}>
            محتاج Personal Access Token بصلاحية repo. تقدر تعمله من
            Settings ← Developer settings ← Personal access tokens.
          </Text>
          <TextInput
            style={styles.input}
            placeholder="ghp_xxxxxxxxxxxx"
            placeholderTextColor={colors.textFaint}
            value={tokenInput}
            onChangeText={setTokenInput}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <Pressable style={styles.primaryButton} onPress={handleConnect} disabled={loading}>
            {loading ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <Text style={styles.primaryButtonLabel}>اتصال</Text>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (stage === STAGE.REPOS) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>المستودعات</Text>
          <View style={styles.headerActions}>
            {onClose && (
              <Pressable onPress={onClose}>
                <Text style={styles.linkAction}>إلغاء</Text>
              </Pressable>
            )}
            <Pressable onPress={handleDisconnect}>
              <Text style={styles.linkAction}>قطع الاتصال</Text>
            </Pressable>
          </View>
        </View>
        {loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} />
        ) : (
          <FlatList
            data={repos}
            keyExtractor={(r) => r.fullName}
            contentContainerStyle={styles.listPad}
            renderItem={({ item }) => (
              <Pressable style={styles.row} onPress={() => openRepo(item)}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowSubtitle}>{item.owner}</Text>
              </Pressable>
            )}
          />
        )}
        {error && <Text style={styles.error}>{error}</Text>}
      </SafeAreaView>
    );
  }

  // STAGE.BROWSE
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => setStage(STAGE.REPOS)}>
          <Text style={styles.linkAction}>◂ المستودعات</Text>
        </Pressable>
        <Text style={styles.title}>{repo?.name}</Text>
        <Pressable onPress={() => setCreatingFile((v) => !v)}>
          <Text style={styles.linkAction}>{creatingFile ? 'إلغاء' : '+ ملف جديد'}</Text>
        </Pressable>
      </View>
      {creatingFile && (
        <View style={styles.newFileRow}>
          <TextInput
            style={styles.newFileInput}
            placeholder={path ? `${path}/اسم-الملف.js` : 'اسم-الملف.js'}
            placeholderTextColor={colors.textFaint}
            value={newFileName}
            onChangeText={setNewFileName}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
          />
          <Pressable style={styles.newFileButton} onPress={handleCreateFile} disabled={creating}>
            {creating ? (
              <ActivityIndicator color={colors.bg} size="small" />
            ) : (
              <Text style={styles.newFileButtonLabel}>إنشاء</Text>
            )}
          </Pressable>
        </View>
      )}
      <View style={styles.breadcrumb}>
        <Text style={styles.breadcrumbText}>/{path}</Text>
        {path !== '' && (
          <Pressable onPress={goUp}>
            <Text style={styles.linkAction}>لأعلى</Text>
          </Pressable>
        )}
      </View>
      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} />
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(e) => e.path}
          contentContainerStyle={styles.listPad}
          renderItem={({ item }) => (
            <Pressable style={styles.row} onPress={() => handleEntryPress(item)}>
              <Text style={styles.rowIcon}>{item.type === 'dir' ? '📁' : '📄'}</Text>
              <Text style={styles.rowTitle}>{item.name}</Text>
            </Pressable>
          )}
        />
      )}
      {error && <Text style={styles.error}>{error}</Text>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  centerPad: { padding: spacing.lg, gap: spacing.md, marginTop: spacing.xl },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  title: { color: colors.textPrimary, fontFamily: fonts.ui, fontSize: 18 },
  subtitle: { color: colors.textSecondary, fontFamily: fonts.uiRegular, fontSize: 13, lineHeight: 20 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    color: colors.textPrimary,
    fontFamily: fonts.code,
    fontSize: 14,
  },
  primaryButton: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  primaryButtonLabel: { color: colors.bg, fontFamily: fonts.ui, fontSize: 15 },
  linkAction: { color: colors.accent, fontFamily: fonts.uiRegular, fontSize: 13 },
  listPad: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowIcon: { fontSize: 16 },
  rowTitle: { color: colors.textPrimary, fontFamily: fonts.uiRegular, fontSize: 14 },
  rowSubtitle: { color: colors.textFaint, fontFamily: fonts.uiRegular, fontSize: 12, marginLeft: 'auto' },
  breadcrumb: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  breadcrumbText: { color: colors.textFaint, fontFamily: fonts.code, fontSize: 12 },
  error: { color: colors.danger, fontFamily: fonts.uiRegular, fontSize: 13, padding: spacing.md },
  newFileRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  newFileInput: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    fontFamily: fonts.code,
    fontSize: 13,
  },
  newFileButton: {
    backgroundColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  newFileButtonLabel: { color: colors.bg, fontFamily: fonts.ui, fontSize: 13 },
});
