package kz.nodefora.mobile

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class BackendTest {
 private class Store:SessionStore {var s:Session?=null;override fun load()=s;override fun save(session:Session){s=session};override fun clear(){s=null}}
 private data class Call(val method:String,val path:String,val bearer:String?,val body:JSONObject?)
 private class Fake:Transport {
  val calls=mutableListOf<Call>();var active=true;var role="owner";var reject=false
  override fun execute(method:String,path:String,bearer:String?,body:JSONObject?,prefer:String?):HttpResult {
   calls+=Call(method,path,bearer,body)
   return when{
    path.contains("grant_type=password")->HttpResult(200,"""{"access_token":"access","refresh_token":"refresh","expires_at":4000,"user":{"id":"u1","email":"dev@example.test"}}""")
    path.contains("grant_type=refresh_token")->HttpResult(200,"""{"access_token":"newaccess","refresh_token":"newrefresh","expires_at":8000,"user":{"id":"u1","email":"dev@example.test"}}""")
    path.startsWith("/auth/v1/logout")->HttpResult(204,"")
    path.startsWith("/auth/v1/user")->HttpResult(200,"""{"id":"u1"}""")
    path.contains("nodefora_members")->HttpResult(200,if(active)"""[{"user_id":"u1","display_name":"Developer","role":"$role","active":true}]""" else "[]")
    path.contains("nodefora_projects") || path.contains("nodefora_public_catalog")->HttpResult(200,"""[{"slug":"venueos","name":"VENUEOS","description":"POS","lead_id":"u1","co_lead_ids":[]}]""")
    path.contains("nodefora_unread_chats")->HttpResult(200,"""[{"project_slug":"venueos","unread":2}]""")
    path.contains("nodefora_my_profile")->HttpResult(200,"""[{"slug":"sergey","display_name":"Developer","bio":"Lead"}]""")
    path.contains("nodefora_chat_messages")&&method=="GET"->HttpResult(200,"""[{"id":2,"author_id":"u2","body":"Hello","created_at":"2026-12-31T12:00:00Z"}]""")
    path.contains("nodefora_edit_patch_note")&&reject->HttpResult(403,"{}")
    method=="POST"||method=="PATCH"->HttpResult(200,"[]")
    else->HttpResult(200,"[]")
   }
  }
 }
 @Test fun guestDoesNotReadPrivateTablesOrUseBearer(){
  val f=Fake();val api=NodeforaApi(f,Store()){1000}
  val w=api.workspace(false)
  assertNull(w.me);assertEquals("VENUEOS",w.projects.single().name)
  assertTrue(f.calls.all{it.bearer==null})
  assertFalse(f.calls.any{it.path.contains("nodefora_members")||it.path.contains("nodefora_tasks")||it.path.contains("nodefora_unread_chats")})
 }
 @Test fun loginUsesExistingAuthAndMembershipAndLead(){
  val f=Fake();val st=Store();val api=NodeforaApi(f,st){1000}
  val w=api.login("dev@example.test","test-placeholder")
  assertEquals("u1",w.me?.id);assertTrue(w.isLead(w.projects.single()));assertEquals(2L,w.unread["venueos"])
  assertNotNull(st.s);assertEquals("access",f.calls.first{it.path.startsWith("/auth/v1/user")}.bearer)
  assertTrue(api.logout());assertNull(st.s);assertTrue(f.calls.last().path.contains("scope=local"))
 }
 @Test fun inactiveMemberDeniedClearsSession(){
  val f=Fake();f.active=false;val st=Store();val api=NodeforaApi(f,st){1000}
  try{api.login("dev@example.test","test-placeholder");fail("inactive allowed")}catch(_:MemberRequired){}
  assertNull(st.s);assertFalse(api.hasSession())
 }
 @Test fun expiredSessionRefreshesAndRotates(){
  val f=Fake();val st=Store();st.s=Session("old","oldrefresh",500,"u1","dev@example.test")
  val api=NodeforaApi(f,st){1000};api.unread()
  assertEquals("newrefresh",st.s?.refresh);assertEquals("newaccess",f.calls.last().bearer)
  assertEquals("oldrefresh",f.calls.first().body?.getString("refresh_token"))
 }
 @Test fun writesUseRealRlsEndpointsAndNeverSpoofAuthor(){
  val f=Fake();val st=Store();st.s=Session("access","refresh",3000,"u1","dev@example.test")
  val api=NodeforaApi(f,st){1000};api.sendChat("venueos"," message ");api.markChat("venueos",2);api.patch("venueos","2.1.6","Title","Body","2026-12-31")
  assertEquals("message",f.calls[0].body?.getString("body"));assertFalse(f.calls[0].body!!.has("author_id"));assertEquals("access",f.calls[0].bearer)
  assertTrue(f.calls[1].path.endsWith("nodefora_read_chat"));assertEquals(2L,f.calls[1].body?.getLong("p_through"))
  assertTrue(f.calls[2].path.endsWith("nodefora_patch_notes"));assertFalse(f.calls[2].body!!.has("author_id"))
  f.reject=true;try{api.patch("venueos","2.1.6","Title","Body","2026-12-31","note");fail("server denied")}catch(e:ApiFailure){assertEquals(403,e.status)}
 }
}
