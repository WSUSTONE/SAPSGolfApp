import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Modal,
  ActivityIndicator,
  Alert,
  Dimensions,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../config/supabase';
import { Colors } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

const BUCKET_NAME = 'scorecard-images';

let imagePickerModule = null;

const getImagePickerModule = async () => {
  if (imagePickerModule) return imagePickerModule;

  try {
    imagePickerModule = await import('expo-image-picker');
    return imagePickerModule;
  } catch (error) {
    console.error('[ScorecardPhoto] expo-image-picker native module unavailable:', error);
    return null;
  }
};

const ScorecardPhoto = ({ playerMatchId, existingImageUrl, canEdit, onImageChanged, triggerOpen, onTriggerHandled }) => {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [imageUrl, setImageUrl] = useState(existingImageUrl || null);
  const [uploading, setUploading] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);

  // Update local state when prop changes
  React.useEffect(() => {
    if (existingImageUrl !== undefined) {
      setImageUrl(existingImageUrl || null);
    }
  }, [existingImageUrl]);

  const requestPermissions = useCallback(async (useCamera) => {
    const ImagePicker = await getImagePickerModule();
    if (!ImagePicker) {
      Alert.alert(
        'Photo Feature Unavailable',
        'Photo capture is not available in this build. Please reinstall/update the app.'
      );
      return false;
    }

    if (useCamera) {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Camera access is needed to take scorecard photos.');
        return false;
      }
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Photo library access is needed to select scorecard photos.');
        return false;
      }
    }
    return true;
  }, []);

  const pickImage = useCallback(async (useCamera) => {
    const hasPermission = await requestPermissions(useCamera);
    if (!hasPermission) return;

    const ImagePicker = await getImagePickerModule();
    if (!ImagePicker) return;

    const options = {
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.8,
    };

    let result;
    if (useCamera) {
      result = await ImagePicker.launchCameraAsync(options);
    } else {
      result = await ImagePicker.launchImageLibraryAsync(options);
    }

    if (!result.canceled && result.assets?.[0]) {
      await uploadImage(result.assets[0]);
    }
  }, [playerMatchId]);

  const uploadImage = useCallback(async (asset) => {
    if (!playerMatchId) return;

    setUploading(true);
    try {
      // Read the file as a blob
      const response = await fetch(asset.uri);
      const blob = await response.blob();

      // Generate unique file path
      const fileExt = asset.uri.split('.').pop() || 'jpg';
      const filePath = `${playerMatchId}/${Date.now()}.${fileExt}`;

      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(filePath, blob, {
          contentType: asset.mimeType || 'image/jpeg',
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(filePath);

      const publicUrl = urlData.publicUrl;

      // Save URL to player_matches record via RPC (bypasses RLS)
      const { error: updateError } = await supabase
        .rpc('update_scorecard_image_url', {
          p_player_match_id: playerMatchId,
          p_image_url: publicUrl,
        });

      if (updateError) throw updateError;

      setImageUrl(publicUrl);
      onImageChanged?.(publicUrl);
    } catch (err) {
      console.error('[ScorecardPhoto] Upload failed:', err);
      Alert.alert('Upload Failed', err.message || 'Failed to upload scorecard photo.');
    } finally {
      setUploading(false);
    }
  }, [playerMatchId, onImageChanged]);

  const handleRemoveImage = useCallback(async () => {
    Alert.alert(
      'Remove Photo',
      'Are you sure you want to remove this scorecard photo?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setUploading(true);
            try {
              // Extract file path from URL
              if (imageUrl) {
                const urlParts = imageUrl.split(`${BUCKET_NAME}/`);
                if (urlParts.length > 1) {
                  const filePath = urlParts[1];
                  await supabase.storage.from(BUCKET_NAME).remove([filePath]);
                }
              }

              // Clear URL from player_matches record via RPC (bypasses RLS)
              const { error: updateError } = await supabase
                .rpc('remove_scorecard_image_url', {
                  p_player_match_id: playerMatchId,
                });

              if (updateError) throw updateError;

              setImageUrl(null);
              onImageChanged?.(null);
            } catch (err) {
              console.error('[ScorecardPhoto] Remove failed:', err);
              Alert.alert('Error', err.message || 'Failed to remove photo.');
            } finally {
              setUploading(false);
            }
          },
        },
      ]
    );
  }, [imageUrl, playerMatchId, onImageChanged]);

  const showImageOptions = useCallback(() => {
    if (imageUrl) {
      // Already has an image — show view/replace/remove options
      Alert.alert('Scorecard Photo', null, [
        { text: 'View Full Size', onPress: () => setPreviewVisible(true) },
        { text: 'Take New Photo', onPress: () => pickImage(true) },
        { text: 'Choose from Library', onPress: () => pickImage(false) },
        { text: 'Remove Photo', style: 'destructive', onPress: handleRemoveImage },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } else {
      // No image — show capture options
      Alert.alert('Add Scorecard Photo', 'How would you like to add a scorecard photo?', [
        { text: 'Take Photo', onPress: () => pickImage(true) },
        { text: 'Choose from Library', onPress: () => pickImage(false) },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  }, [imageUrl, pickImage, handleRemoveImage]);

  // Imperative trigger from parent (camera button in header)
  React.useEffect(() => {
    if (triggerOpen) {
      showImageOptions();
      onTriggerHandled?.();
    }
  }, [triggerOpen, showImageOptions, onTriggerHandled]);

  return (
    <View style={styles.container}>
      {uploading ? (
        <View style={styles.uploadingContainer}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.uploadingText}>Uploading...</Text>
        </View>
      ) : imageUrl ? (
        // Show thumbnail of uploaded image
        <TouchableOpacity
          style={styles.thumbnailContainer}
          onPress={canEdit ? showImageOptions : () => setPreviewVisible(true)}
          activeOpacity={0.7}
        >
          <Image source={{ uri: imageUrl }} style={styles.thumbnail} resizeMode="cover" />
          <View style={styles.thumbnailOverlay}>
            <Ionicons name="camera" size={16} color="white" />
            <Text style={styles.thumbnailText}>Scorecard Photo</Text>
          </View>
        </TouchableOpacity>
      ) : canEdit ? (
        // Show add photo button
        <TouchableOpacity
          style={styles.addPhotoButton}
          onPress={showImageOptions}
          activeOpacity={0.7}
        >
          <Ionicons name="camera-outline" size={22} color={colors.primary} />
          <Text style={styles.addPhotoText}>Add Scorecard Photo</Text>
        </TouchableOpacity>
      ) : (
        // Read-only, no photo — show subtle placeholder
        <View style={styles.noPhotoPlaceholder}>
          <Ionicons name="camera-outline" size={18} color={Colors.gray400 || '#BDBDBD'} />
          <Text style={styles.noPhotoText}>No scorecard photo</Text>
        </View>
      )}

      {/* Full-screen preview modal */}
      <Modal
        visible={previewVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewVisible(false)}
      >
        <View style={styles.modalContainer}>
          <TouchableOpacity
            style={styles.modalCloseButton}
            onPress={() => setPreviewVisible(false)}
          >
            <Ionicons name="close-circle" size={36} color="white" />
          </TouchableOpacity>
          <ScrollView
            style={styles.modalScrollView}
            contentContainerStyle={styles.modalScrollContent}
            maximumZoomScale={4}
            minimumZoomScale={1}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            bouncesZoom={true}
          >
            {imageUrl && (
              <Image
                source={{ uri: imageUrl }}
                style={styles.fullImage}
                resizeMode="contain"
              />
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

const makeStyles = (colors) => StyleSheet.create({
  container: {
    marginVertical: 8,
    marginHorizontal: 16,
  },
  uploadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cardBackground,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  uploadingText: {
    marginLeft: 8,
    fontSize: 14,
    color: colors.textLight,
  },
  thumbnailContainer: {
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  thumbnail: {
    width: '100%',
    height: 120,
  },
  thumbnailOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingVertical: 6,
    gap: 6,
  },
  thumbnailText: {
    color: 'white',
    fontSize: 13,
    fontWeight: '600',
  },
  addPhotoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cardBackground,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.primary || '#1B5E20',
    borderStyle: 'dashed',
    gap: 8,
  },
  addPhotoText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary || '#1B5E20',
  },
  noPhotoPlaceholder: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cardBackground,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 6,
  },
  noPhotoText: {
    fontSize: 13,
    color: Colors.gray400 || '#BDBDBD',
    fontStyle: 'italic',
  },
  // Full-screen modal
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
  },
  modalScrollView: {
    flex: 1,
    width: '100%',
  },
  modalScrollContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: screenWidth,
    height: screenHeight * 0.8,
  },
});

export default ScorecardPhoto;
