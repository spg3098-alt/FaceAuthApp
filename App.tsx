import 'react-native-gesture-handler';
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';

import HomeScreen from './src/screens/HomeScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import AttendanceScreen from './src/screens/AttendanceScreen';
import LogsScreen from './src/screens/LogsScreen';
import ManageScreen from './src/screens/ManageScreen';

const Stack = createStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <StatusBar style="light" />
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerStyle: { backgroundColor: '#1a237e' },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: 'bold' },
        }}
      >
        <Stack.Screen name="Home" component={HomeScreen} options={{ title: 'FaceAuth · NHAI' }} />
        <Stack.Screen name="Register" component={RegisterScreen} options={{ title: 'Register Face' }} />
        <Stack.Screen name="Attendance" component={AttendanceScreen} options={{ title: 'Mark Attendance', headerShown: false }} />
        <Stack.Screen name="Logs" component={LogsScreen} options={{ title: 'Attendance Logs' }} />
        <Stack.Screen name="Manage" component={ManageScreen} options={{ title: 'Deregister Faces' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
