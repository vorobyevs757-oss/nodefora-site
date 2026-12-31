package kz.nodefora.mobile

import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.assertIsDisplayed
import org.junit.Rule
import org.junit.Test

class UiSmokeTest {
 @get:Rule val compose=createAndroidComposeRule<MainActivity>()
 @Test fun startsAtRealLogin(){
  compose.onNodeWithText("Войти в NODEFORA").assertIsDisplayed()
  compose.onNodeWithText("Продолжить как гость").assertIsDisplayed()
 }
}
