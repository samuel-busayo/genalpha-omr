import { Directory, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { logger } from '@/utils/logger';

const log = logger.create('FileSystem');

/** Root directories for all offline file storage */
export const FS_DIRS = {
  PACKAGES: 'packages',
  SCANS: 'scans',
  RESULTS: 'results',
  LOGS: 'logs',
  CACHE: 'cache',
  TMP: 'tmp',
} as const;

export type FsDir = (typeof FS_DIRS)[keyof typeof FS_DIRS];

/**
 * Initialise all required app directories.
 * Call once during the startup pipeline before any file operations.
 */
export async function initFileSystem(): Promise<void> {
  if (Platform.OS === 'web') {
    log.info('Skipping filesystem init on web platform');
    return;
  }

  log.info('Initialising app directories...');

  const dirs = Object.values(FS_DIRS);
  for (const dirName of dirs) {
    try {
      const dir = new Directory(Paths.document, dirName);
      if (!dir.exists) {
        dir.create();
        log.debug(`Created directory: ${dirName}`);
      } else {
        log.debug(`Directory already exists: ${dirName}`);
      }
    } catch (err) {
      log.error(`Failed to create directory: ${dirName}`, err);
      throw err;
    }
  }

  log.info('All app directories ready');
}

/**
 * Get a Directory reference for a named app folder.
 */
export function getAppDirectory(dir: FsDir): Directory | null {
  if (Platform.OS === 'web') return null;
  return new Directory(Paths.document, dir);
}

/**
 * Get the absolute URI for a named app directory.
 */
export function getAppDirectoryUri(dir: FsDir): string | null {
  const d = getAppDirectory(dir);
  return d?.uri ?? null;
}
