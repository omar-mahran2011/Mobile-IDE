import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Cairo_400Regular, Cairo_600SemiBold } from '@expo-google-fonts/cairo';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import { View, ActivityIndicator } from 'react-native';
import EditorScreen from './src/screens/EditorScreen';
import GithubScreen from './src/screens/GithubScreen';
import { colors } from './src/theme/tokens';

// A "file" as it lives in App state carries its live editing state alongside
// the GitHub identity that lets us commit it back:
// { owner, repo, path, name, sha, content, dirty }

export default function App() {
  const [fontsLoaded] = useFonts({
    Cairo_400Regular,
    Cairo_600SemiBold,
    JetBrainsMono_400Regular,
  });
  const [files, setFiles] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showGithub, setShowGithub] = useState(true);

  const sameFile = (a, b) => a.owner === b.owner && a.repo === b.repo && a.path === b.path;

  const handleOpenFile = (file) => {
    setFiles((prev) => {
      const existing = prev.findIndex((f) => sameFile(f, file));
      if (existing >= 0) {
        setActiveIndex(existing);
        return prev;
      }
      setActiveIndex(prev.length);
      return [...prev, { ...file, dirty: false }];
    });
    setShowGithub(false);
  };

  const handleUpdateFile = (index, patch) => {
    setFiles((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  };

  const handleCloseTab = (index) => {
    setFiles((prev) => {
      const next = prev.filter((_, i) => i !== index);
      setActiveIndex((current) => {
        if (next.length === 0) return 0;
        return Math.max(0, Math.min(current, next.length - 1));
      });
      if (next.length === 0) setShowGithub(true);
      return next;
    });
  };

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {showGithub ? (
        <GithubScreen
          onOpenFile={handleOpenFile}
          onClose={files.length > 0 ? () => setShowGithub(false) : undefined}
        />
      ) : (
        <EditorScreen
          files={files}
          activeIndex={activeIndex}
          onSwitchTab={setActiveIndex}
          onCloseTab={handleCloseTab}
          onAddTab={() => setShowGithub(true)}
          onUpdateFile={handleUpdateFile}
        />
      )}
    </SafeAreaProvider>
  );
}
