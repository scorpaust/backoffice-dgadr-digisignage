import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  ImageResizeMode,
  Platform,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, layout } from "../constants/theme";

interface SmartImageProps {
  uri?: string;
  style?: StyleProp<ViewStyle>;
  resizeMode?: ImageResizeMode;
  emptyLabel?: string;
  errorLabel?: string;
}

type Status = "idle" | "loading" | "loaded" | "error";

const SmartImage: React.FC<SmartImageProps> = ({
  uri,
  style,
  resizeMode = "cover",
  emptyLabel = "Sem imagem",
  errorLabel = "Erro ao carregar imagem",
}) => {
  const [status, setStatus] = useState<Status>(uri ? "loading" : "idle");
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    opacity.setValue(0);
    setStatus(uri ? "loading" : "idle");
  }, [uri]);

  const handleLoad = () => {
    setStatus("loaded");
    Animated.timing(opacity, {
      toValue: 1,
      duration: 200,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  };

  const showPlaceholder = status === "idle" || status === "error";

  return (
    <View style={[styles.container, style]}>
      {uri ? (
        <Animated.Image
          source={{ uri }}
          resizeMode={resizeMode}
          style={[StyleSheet.absoluteFill, { opacity }]}
          onLoadStart={() => setStatus("loading")}
          onLoad={handleLoad}
          onError={() => setStatus("error")}
        />
      ) : null}
      {status === "loading" && (
        <View style={styles.overlay}>
          <ActivityIndicator size="small" color={palette.accent} />
        </View>
      )}
      {showPlaceholder && (
        <View style={styles.overlay}>
          <Ionicons
            name={status === "error" ? "alert-circle-outline" : "image-outline"}
            size={22}
            color={palette.textSecondary}
          />
          <Text style={styles.placeholderText}>
            {status === "error" ? errorLabel : emptyLabel}
          </Text>
        </View>
      )}
    </View>
  );
};

export default SmartImage;

const styles = StyleSheet.create({
  container: {
    backgroundColor: palette.surfaceElevated,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: layout.spacing.xs,
  },
  placeholderText: {
    color: palette.textSecondary,
    fontSize: 11,
    fontWeight: "500",
    textAlign: "center",
  },
});
