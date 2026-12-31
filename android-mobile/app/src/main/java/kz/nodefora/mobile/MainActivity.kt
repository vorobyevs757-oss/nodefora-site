package kz.nodefora.mobile

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.delay
import java.time.LocalDate
import java.time.ZoneId

private val Navy=Color(0xFF101827)
private val Panel=Color(0xFF182336)
private val Blue=Color(0xFF75A8FF)
private val Mint=Color(0xFF48DDC4)
private val SoftBlue=Color(0xFF1859BE)
private val DarkColors=darkColorScheme(primary=Blue,secondary=Mint,background=Navy,surface=Panel,
 surfaceVariant=Color(0xFF22314A),onBackground=Color(0xFFF3F7FF),onSurface=Color(0xFFE5EDFF),onSurfaceVariant=Color(0xFFB3C4DD))
private val LightColors=lightColorScheme(primary=SoftBlue,secondary=Color(0xFF007B6B),background=Color(0xFFF4F7FC),
 surface=Color.White,surfaceVariant=Color(0xFFE4EAF4),onBackground=Color(0xFF15253A),onSurface=Color(0xFF142239),onSurfaceVariant=Color(0xFF485A74))
class MainActivity:ComponentActivity() {
 override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState);enableEdgeToEdge()
  setContent{val vm:AppViewModel=viewModel();SideEffect{WindowCompat.getInsetsController(window,window.decorView).isAppearanceLightStatusBars=!vm.dark;WindowCompat.getInsetsController(window,window.decorView).isAppearanceLightNavigationBars=!vm.dark};MaterialTheme(colorScheme=if(vm.dark)DarkColors else LightColors){Surface(Modifier.fillMaxSize(),color=MaterialTheme.colorScheme.background){Nodefora(vm)}}}
 }
}
private enum class Screen(val title:String,val icon:ImageVector){HOME("Главная",Icons.Default.Home),PROJECTS("Проекты",Icons.Default.List),CHAT("Чаты",Icons.Default.Email),CABINET("Кабинет",Icons.Default.DateRange),PROFILE("Профиль",Icons.Default.Person)}
@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun Nodefora(vm:AppViewModel){
 val w=vm.workspace
 if(w==null){
  if(!vm.initialized){Box(Modifier.fillMaxSize(),contentAlignment=Alignment.Center){CircularProgressIndicator()};return}
  LoginScreen(vm);return
 }
 var screen by rememberSaveable{mutableStateOf(Screen.HOME.name)}
 var project by rememberSaveable{mutableStateOf<String?>(null)}
 val tab=Screen.entries.first{it.name==screen}
 val selected=project?.let{slug->w.projects.firstOrNull{it.slug==slug}}
 val activeChat=vm.chatProject?.let{slug->w.projects.firstOrNull{it.slug==slug}}
 val unread=w.unread.values.sum()
 fun navigate(s:Screen){vm.closeChat();project=null;screen=s.name;vm.dismissMessage()}
 fun openProject(slug:String){navigate(Screen.PROJECTS);project=slug}
 fun openChat(slug:String){navigate(Screen.CHAT);vm.openChat(slug)}
 BackHandler(enabled=selected!=null||activeChat!=null||tab!=Screen.HOME){
  if(activeChat!=null)vm.closeChat()else if(selected!=null)project=null else navigate(Screen.HOME)
 }
 val tabs=if(w.me!=null)Screen.entries else listOf(Screen.HOME,Screen.PROJECTS,Screen.PROFILE)
 Scaffold(
  topBar={
   TopAppBar(title={Column{Text(if(activeChat!=null)activeChat.name else if(selected!=null)selected.name else "NODEFORA",fontWeight=FontWeight.Black,maxLines=1,overflow=TextOverflow.Ellipsis)
     Text(if(activeChat!=null)"Командная дискуссия" else "MISSION CONTROL",style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.secondary)}},
    navigationIcon={if(activeChat!=null||selected!=null)IconButton(onClick={if(activeChat!=null)vm.closeChat()else project=null}){Icon(Icons.Default.ArrowBack,contentDescription="Назад")}},
    actions={IconButton(enabled=!vm.loading,onClick={if(activeChat!=null)vm.loadChat(activeChat.slug)else vm.refresh()}){Icon(Icons.Default.Refresh,contentDescription="Обновить")}})
  },
  bottomBar={if(activeChat==null)NavigationBar{tabs.forEach{s->
   NavigationBarItem(selected=tab==s,onClick={navigate(s)},icon={if(s==Screen.CHAT&&unread>0)BadgedBox(badge={Badge{Text(if(unread>99)"99+" else unread.toString())}}){Icon(s.icon,contentDescription=s.title)}else Icon(s.icon,contentDescription=s.title)},label={Text(s.title,fontSize=11.sp,maxLines=1)})
  }}}
 ){padding->
  Column(Modifier.fillMaxSize().padding(padding)){
   if(vm.loading)LinearProgressIndicator(Modifier.fillMaxWidth())
   vm.error?.let{MessageBar(it,true,vm::dismissMessage)}
   vm.info?.let{MessageBar(it,false,vm::dismissMessage)}
   Box(Modifier.weight(1f).fillMaxWidth()){
    when(tab){
     Screen.HOME->Home(w,::openProject,{navigate(Screen.CABINET)})
     Screen.PROJECTS->if(selected==null)Projects(w,::openProject)else ProjectDetail(w,selected,vm,::openChat)
     Screen.CHAT->if(activeChat==null)ChatList(w,::openChat)else ChatScreen(w,activeChat,vm)
     Screen.CABINET->Cabinet(w,vm,::openProject)
     Screen.PROFILE->ProfileScreen(w,vm)
    }
   }
  }
 }
}
@Composable private fun LoginScreen(vm:AppViewModel){
 var email by rememberSaveable{mutableStateOf("")};var pass by remember{mutableStateOf("")};var show by remember{mutableStateOf(false)}
 Column(Modifier.fillMaxSize().safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(24.dp),verticalArrangement=Arrangement.Center){
  Brand()
  Spacer(Modifier.height(34.dp))
  Text("С возвращением",style=MaterialTheme.typography.headlineMedium,fontWeight=FontWeight.Bold)
  Text("Войдите в рабочий кабинет команды NODEFORA.",color=MaterialTheme.colorScheme.onSurfaceVariant)
  Spacer(Modifier.height(22.dp))
  OutlinedTextField(email,{email=it},Modifier.fillMaxWidth(),label={Text("Email")},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Email))
  Spacer(Modifier.height(10.dp))
  OutlinedTextField(pass,{pass=it},Modifier.fillMaxWidth(),label={Text("Пароль")},singleLine=true,visualTransformation=if(show)VisualTransformation.None else PasswordVisualTransformation(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),trailingIcon={TextButton(onClick={show=!show}){Text(if(show)"Скрыть" else "Показать")}})
  Spacer(Modifier.height(14.dp))
  vm.error?.let{MessageBar(it,true,vm::dismissMessage)}
  vm.info?.let{MessageBar(it,false,vm::dismissMessage)}
  Button(onClick={val p=pass;pass="";vm.login(email,p)},enabled=!vm.loading&&email.isNotBlank()&&pass.isNotBlank(),modifier=Modifier.fillMaxWidth().height(54.dp),shape=RoundedCornerShape(14.dp)){if(vm.loading)CircularProgressIndicator(Modifier.size(24.dp),strokeWidth=2.dp,color=MaterialTheme.colorScheme.onPrimary)else Text("Войти в NODEFORA",fontWeight=FontWeight.Bold)}
  TextButton(onClick={vm.publicMode()},enabled=!vm.loading,modifier=Modifier.fillMaxWidth()){Text("Продолжить как гость")}
  Text("Существующая учётная запись сайта · защищённая сессия",style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
  Spacer(Modifier.height(12.dp));Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){Text("Тёмная тема");Spacer(Modifier.weight(1f));Switch(vm.dark,vm::updateTheme)}
  Text("NODEFORA Mobile · 1.0.0",style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
 }
}
@Composable private fun Brand(){
 Row(verticalAlignment=Alignment.CenterVertically){
  Box(Modifier.size(62.dp).background(Brush.linearGradient(listOf(Color(0xFF193453),Color(0xFF2264C0))),RoundedCornerShape(18.dp)),contentAlignment=Alignment.Center){Text("N",color=Color.White,fontSize=40.sp,fontWeight=FontWeight.Black)}
  Spacer(Modifier.width(14.dp));Column{Text("NODEFORA",fontSize=29.sp,fontWeight=FontWeight.Black,letterSpacing=2.sp);Text("ИНЖЕНЕРНАЯ ПЛАТФОРМА",style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.secondary,fontWeight=FontWeight.Bold)}
 }
}
@Composable private fun MessageBar(text:String,bad:Boolean,dismiss:()->Unit){
 Surface(color=if(bad)MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.secondaryContainer,modifier=Modifier.fillMaxWidth().padding(horizontal=12.dp,vertical=4.dp),shape=RoundedCornerShape(10.dp)){
  Row(verticalAlignment=Alignment.CenterVertically,modifier=Modifier.padding(10.dp)){Text(text,Modifier.weight(1f),style=MaterialTheme.typography.bodySmall,color=if(bad)MaterialTheme.colorScheme.onErrorContainer else MaterialTheme.colorScheme.onSecondaryContainer);TextButton(onClick=dismiss){Text("OK")}}
 }
}
@Composable private fun ScrollPage(content:@Composable ColumnScope.()->Unit){
 Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal=16.dp,vertical=12.dp),verticalArrangement=Arrangement.spacedBy(12.dp),content=content)
}
@Composable private fun Section(title:String,subtitle:String?=null){Column{Text(title,style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold);subtitle?.let{Text(it,color=MaterialTheme.colorScheme.onSurfaceVariant,style=MaterialTheme.typography.bodySmall)}}}
@Composable private fun Block(modifier:Modifier=Modifier,content:@Composable ColumnScope.()->Unit){Card(modifier.fillMaxWidth(),shape=RoundedCornerShape(18.dp),colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface),border=BorderStroke(1.dp,MaterialTheme.colorScheme.outlineVariant)){Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp),content=content)}}
@Composable private fun Pill(text:String,highlight:Boolean=false){
 Surface(shape=RoundedCornerShape(20.dp),color=if(highlight)MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surfaceVariant){Text(text,Modifier.padding(horizontal=9.dp,vertical=5.dp),style=MaterialTheme.typography.labelSmall,color=if(highlight)MaterialTheme.colorScheme.onSecondaryContainer else MaterialTheme.colorScheme.onSurfaceVariant,maxLines=1,overflow=TextOverflow.Ellipsis)}
}
@Composable private fun Empty(text:String){Block{Text(text,color=MaterialTheme.colorScheme.onSurfaceVariant)}}
@Composable private fun Home(w:Workspace,open:(String)->Unit,cabinet:()->Unit){
 ScrollPage{
  Card(colors=CardDefaults.cardColors(containerColor=Color.Transparent),shape=RoundedCornerShape(20.dp)){
   Column(Modifier.background(Brush.linearGradient(listOf(Color(0xFF17385D),Color(0xFF18324C),Color(0xFF19544D)))).padding(20.dp)){
    Text("MISSION CONTROL",color=Mint,fontWeight=FontWeight.Bold,style=MaterialTheme.typography.labelMedium)
    Spacer(Modifier.height(7.dp));Text(w.me?.let{"Привет, "+it.name.substringBefore(" ")}?:"NODEFORA",color=Color.White,fontSize=26.sp,fontWeight=FontWeight.Bold)
    Text(if(w.me!=null)"Все проекты и обновления команды в одном месте." else "Новости, инженерные платформы и публичные релизы.",color=Color(0xFFD3E3F5))
    if(w.me!=null){Spacer(Modifier.height(12.dp));FilledTonalButton(onClick=cabinet){Text("Мой кабинет")}}
   }
  }
  Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(10.dp)){Metric("Проекты",w.projects.size.toString(),Modifier.weight(1f));Metric("Патчноты",w.patches.size.toString(),Modifier.weight(1f))}
  if(w.me!=null)Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(10.dp)){Metric("Открытые задачи",w.tasks.count{it.status!="done"}.toString(),Modifier.weight(1f));Metric("Непрочитано",w.unread.values.sum().toString(),Modifier.weight(1f))}
  Section("Обновления","Последние опубликованные патчноты")
  if(w.patches.isEmpty())Empty("Пока нет обновлений.")else w.patches.take(12).forEach{PatchCard(it,w.projectName(it.project),onOpen={open(it.project)})}
  Section("Проекты")
  w.projects.take(6).forEach{ProjectCard(w,it){open(it.slug)}}
 }
}
@Composable private fun Metric(label:String,value:String,modifier:Modifier=Modifier){Block(modifier){Text(value,style=MaterialTheme.typography.headlineMedium,fontWeight=FontWeight.Black,color=MaterialTheme.colorScheme.primary);Text(label,style=MaterialTheme.typography.labelMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)}}
@Composable private fun Projects(w:Workspace,open:(String)->Unit){var search by rememberSaveable{mutableStateOf("")};ScrollPage{
 Section("Проекты",if(w.me!=null)"Рабочие и публичные проекты команды" else "Публичный каталог")
 OutlinedTextField(search,{search=it},singleLine=true,label={Text("Найти проект")},leadingIcon={Icon(Icons.Default.Search,null)},modifier=Modifier.fillMaxWidth())
 val list=w.projects.filter{it.name.contains(search,true)||it.description.contains(search,true)}
 if(list.isEmpty())Empty("Проекты не найдены.")else list.forEach{ProjectCard(w,it){open(it.slug)}}
}}
@Composable private fun ProjectCard(w:Workspace,p:Project,open:()->Unit){
 val s=w.states.firstOrNull{it.project==p.slug};val tasks=w.tasks.filter{it.project==p.slug}
 Block(Modifier.clickable(onClick=open)){
  Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
   Box(Modifier.size(44.dp).background(MaterialTheme.colorScheme.primaryContainer,RoundedCornerShape(12.dp)),contentAlignment=Alignment.Center){Text(p.name.take(2).uppercase(),fontWeight=FontWeight.Black,color=MaterialTheme.colorScheme.onPrimaryContainer)}
   Spacer(Modifier.width(12.dp));Column(Modifier.weight(1f)){Text(p.name,fontWeight=FontWeight.Bold,style=MaterialTheme.typography.titleMedium);Text(s?.version?.ifBlank{"Версия не указана"}?:"Версия не указана",style=MaterialTheme.typography.labelMedium,color=MaterialTheme.colorScheme.primary)}
   if((w.unread[p.slug]?:0)>0)Badge{Text(w.unread[p.slug].toString())}
  }
  Text(p.description.ifBlank{"Инженерный проект NODEFORA"},maxLines=3,overflow=TextOverflow.Ellipsis,color=MaterialTheme.colorScheme.onSurfaceVariant,style=MaterialTheme.typography.bodyMedium)
  if(s?.stage?.isNotBlank()==true)Pill(s.stage,true)
  if(tasks.isNotEmpty()){val ratio=tasks.count{it.status=="done"}.toFloat()/tasks.size;LinearProgressIndicator(progress={ratio},modifier=Modifier.fillMaxWidth());Text("Готово: "+tasks.count{it.status=="done"}+" / "+tasks.size,style=MaterialTheme.typography.labelSmall)}
 }
}
@Composable private fun PatchCard(note:Patch,project:String,onOpen:(()->Unit)?=null,onEdit:(()->Unit)?=null,onDelete:(()->Unit)?=null){
 var expanded by remember(note.id){mutableStateOf(false)}
 Block{
  Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){Pill(note.version,true);Spacer(Modifier.weight(1f));Text(note.date,style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.onSurfaceVariant)}
  Text(note.title,style=MaterialTheme.typography.titleMedium,fontWeight=FontWeight.Bold)
  Text(project+" · "+note.author,style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.primary)
  Text(note.body,maxLines=if(expanded)Int.MAX_VALUE else 4,overflow=TextOverflow.Ellipsis)
  Row(horizontalArrangement=Arrangement.spacedBy(4.dp)){
   TextButton(onClick={expanded=!expanded}){Text(if(expanded)"Свернуть" else "Подробнее")}
   onOpen?.let{TextButton(onClick=it){Text("Проект")}}
  }
  if(onEdit!=null||onDelete!=null)Row{onEdit?.let{TextButton(onClick=it){Text("Изменить")}};onDelete?.let{TextButton(onClick=it){Text("Удалить",color=MaterialTheme.colorScheme.error)}}}
 }
}
@Composable private fun ProjectDetail(w:Workspace,p:Project,vm:AppViewModel,openChat:(String)->Unit){
 var section by rememberSaveable(p.slug){mutableStateOf("Обзор")};var patchDialog by remember(p.slug){mutableStateOf<Patch?>(null)};var newPatch by remember{mutableStateOf(false)}
 var remove by remember{mutableStateOf<Patch?>(null)};var statusDialog by remember{mutableStateOf(false)};var taskDialog by remember{mutableStateOf<Task?>(null)};var newTask by remember{mutableStateOf(false)}
 val state=w.states.firstOrNull{it.project==p.slug};val lead=w.isLead(p)
 ScrollPage{
  Block{
   Text(p.name,style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Black)
   Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){Pill(state?.version?.ifBlank{"Версия не указана"}?:"Версия не указана",true);if(lead)Pill("Ведущий")}
   Text(p.description.ifBlank{"Инженерный проект NODEFORA"})
   if(state?.stage?.isNotBlank()==true)Text(state.stage,color=MaterialTheme.colorScheme.secondary,fontWeight=FontWeight.Medium)
   if(lead)OutlinedButton(onClick={statusDialog=true},modifier=Modifier.fillMaxWidth()){Text("Изменить версию и статус")}
   if(w.me!=null)Button(onClick={openChat(p.slug)},modifier=Modifier.fillMaxWidth()){Text("Обсуждение проекта"+((w.unread[p.slug]?:0L).takeIf{it>0}?.let{" · "+it}?:""))}
  }
  val sections=if(w.me!=null)listOf("Обзор","Патчноты","Задачи","Команда")else listOf("Обзор","Патчноты","Команда")
  Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)){sections.forEach{s->FilterChip(selected=section==s,onClick={section=s},label={Text(s)})}}
  when(section){
   "Задачи"->{Section("Задачи проекта");if(w.me!=null)Button(onClick={newTask=true}){Text("Новая задача")};val tasks=w.tasks.filter{it.project==p.slug};if(tasks.isEmpty())Empty("Нет задач")else tasks.forEach{TaskCard(w,it){taskDialog=it;vm.openTask(it.id)}}}
   "Команда"->{Section("Команда");if(w.me!=null){val ids=(p.leadIds+(w.participants[p.slug]?:emptyList())).distinct();if(ids.isEmpty())Empty("Участники не назначены")else ids.forEach{id->Block{Text(w.memberName(id),fontWeight=FontWeight.Bold);Pill(if(id in p.leadIds)"Ведущий" else "Участник")}}}else{val team=w.publicTeam.filter{it.project==p.slug};if(team.isEmpty())Empty("Нет публичных участников")else team.forEach{Block{Text(it.name,fontWeight=FontWeight.Bold);Pill(if(it.lead)"Ведущий" else "Участник")}}}}
   "Патчноты"->{
    Section("История обновлений");if(w.me!=null)Button(onClick={newPatch=true}){Text("Опубликовать патчнот")}
    val notes=w.patches.filter{it.project==p.slug};var limit by rememberSaveable{mutableIntStateOf(20)}
    if(notes.isEmpty())Empty("Обновлений пока нет")else notes.take(limit).forEach{n->PatchCard(n,p.name,onEdit=if(lead){{patchDialog=n}}else null,onDelete=if(lead){{remove=n}}else null)}
    if(notes.size>limit)TextButton(onClick={limit+=20}){Text("Показать ещё")}
   }
   else->{Section("Последние обновления");val n=w.patches.filter{it.project==p.slug};if(n.isEmpty())Empty("Пока нет описания релизов")else n.take(3).forEach{PatchCard(it,p.name)};TextButton(onClick={section="Патчноты"}){Text("Все патчноты")};if(w.me!=null){Section("Работа команды");val tasks=w.tasks.filter{it.project==p.slug};Text(tasks.count{it.status=="done"}.toString()+" выполнено из "+tasks.size);TextButton(onClick={section="Задачи"}){Text("Перейти к задачам")}}}
  }
 }
 if(newPatch||patchDialog!=null)PatchEditor(p,patchDialog,vm){newPatch=false;patchDialog=null}
 if(statusDialog)StatusEditor(p,state,vm){statusDialog=false}
 remove?.let{n->AlertDialog(onDismissRequest={remove=null},title={Text("Удалить патчнот?")},text={Text(n.title)},confirmButton={TextButton(enabled=!vm.loading,onClick={vm.deletePatch(n.id){remove=null}}){Text("Удалить",color=MaterialTheme.colorScheme.error)}},dismissButton={TextButton(onClick={remove=null}){Text("Отмена")}})}
 if(newTask)TaskEditor(w,p,vm){newTask=false}
 taskDialog?.let{t->val current=w.tasks.firstOrNull{it.id==t.id}?:t;TaskDetails(w,current,vm){taskDialog=null}}
}
@Composable private fun Cabinet(w:Workspace,vm:AppViewModel,open:(String)->Unit){
 var taskDialog by remember{mutableStateOf<Task?>(null)};var newTask by remember{mutableStateOf(false)};var filter by rememberSaveable{mutableStateOf("Все")}
 ScrollPage{
  Section("Мой кабинет","Задачи, участие и ответственность")
  Block{Text(w.me?.name.orEmpty(),fontWeight=FontWeight.Bold,style=MaterialTheme.typography.titleLarge);Pill(w.me?.label().orEmpty(),true);Text(w.email,color=MaterialTheme.colorScheme.onSurfaceVariant)}
  val my=w.tasks.filter{it.assignee==w.me?.id}
  Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(10.dp)){Metric("Открыто",my.count{it.status!="done"}.toString(),Modifier.weight(1f));Metric("Готово",my.count{it.status=="done"}.toString(),Modifier.weight(1f))}
  Section("Назначенные проекты")
  val owned=w.projects.filter{p->w.isLead(p)||w.me?.id?.let{it in (w.participants[p.slug]?:emptyList())}==true}
  if(owned.isEmpty())Empty("Нет назначенных проектов")else owned.forEach{p->ProjectCard(w,p){open(p.slug)}}
  Row(verticalAlignment=Alignment.CenterVertically){Text("Мои задачи",style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold,modifier=Modifier.weight(1f));Button(onClick={newTask=true},enabled=w.projects.isNotEmpty()){Text("Новая")}}
  Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)){listOf("Все","Открытые","Готовые").forEach{FilterChip(filter==it,{filter=it},label={Text(it)})}}
  val tasks=my.filter{filter=="Все"||(filter=="Готовые"&&it.status=="done")||(filter=="Открытые"&&it.status!="done")}
  if(tasks.isEmpty())Empty("Нет задач в этом разделе")else tasks.forEach{TaskCard(w,it){taskDialog=it;vm.openTask(it.id)}}
 }
 if(newTask)TaskEditor(w,null,vm){newTask=false}
 taskDialog?.let{t->TaskDetails(w,w.tasks.firstOrNull{it.id==t.id}?:t,vm){taskDialog=null}}
}
@Composable private fun TaskCard(w:Workspace,t:Task,open:()->Unit){Block(Modifier.clickable(onClick=open)){Pill(TASK_STATUSES[t.status]?:t.status,t.status=="done");Text(t.title,fontWeight=FontWeight.Bold);Text(w.projectName(t.project)+" · "+w.memberName(t.assignee),color=MaterialTheme.colorScheme.onSurfaceVariant,style=MaterialTheme.typography.bodySmall);if(t.description.isNotBlank())Text(t.description,maxLines=2,overflow=TextOverflow.Ellipsis)}}
@Composable private fun ChatList(w:Workspace,open:(String)->Unit){ScrollPage{Section("Чаты проектов","Командные сообщения синхронизируются с сайтом");w.projects.forEach{p->Block(Modifier.clickable{open(p.slug)}){Row(verticalAlignment=Alignment.CenterVertically){Box(Modifier.size(42.dp).background(MaterialTheme.colorScheme.primaryContainer,CircleShape),contentAlignment=Alignment.Center){Text(p.name.take(2),fontWeight=FontWeight.Bold,color=MaterialTheme.colorScheme.onPrimaryContainer)};Spacer(Modifier.width(10.dp));Column(Modifier.weight(1f)){Text(p.name,fontWeight=FontWeight.Bold);Text("Открыть обсуждение",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)};val n=w.unread[p.slug]?:0;if(n>0)Badge{Text(n.toString())}}}}}}
@Composable private fun ChatScreen(w:Workspace,p:Project,vm:AppViewModel){
 var text by remember(p.slug){mutableStateOf("")};val listState=rememberLazyListState();val lifecycle=LocalLifecycleOwner.current.lifecycle
 LaunchedEffect(p.slug){while(true){delay(25000);if(lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED))vm.loadChat(p.slug)}}
 LaunchedEffect(vm.messages.lastOrNull()?.id){if(vm.messages.isNotEmpty())listState.scrollToItem(0)}
 Column(Modifier.fillMaxSize().imePadding()){
  if(vm.chatLoading)LinearProgressIndicator(Modifier.fillMaxWidth())
  if(vm.messages.isEmpty()&&!vm.chatLoading)Box(Modifier.weight(1f).fillMaxWidth(),contentAlignment=Alignment.Center){Text("Сообщений ещё нет.",color=MaterialTheme.colorScheme.onSurfaceVariant)}
  else LazyColumn(Modifier.weight(1f).fillMaxWidth(),reverseLayout=true,state=listState,contentPadding=PaddingValues(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
   items(vm.messages.asReversed(),key={it.id}){m->val mine=m.author==w.me?.id
    Row(Modifier.fillMaxWidth(),horizontalArrangement=if(mine)Arrangement.End else Arrangement.Start){
     Surface(color=if(mine)MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,shape=RoundedCornerShape(16.dp),modifier=Modifier.widthIn(max=320.dp)){
      Column(Modifier.padding(12.dp)){Text(if(mine)"Вы" else w.memberName(m.author),fontWeight=FontWeight.Bold,style=MaterialTheme.typography.labelMedium,color=if(mine)MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.secondary);Text(m.body,color=if(mine)MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface);Text(m.at.take(16).replace("T"," "),style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.onSurfaceVariant)}
     }
    }
   }
   if(vm.messages.size>=100)item{TextButton(onClick={vm.loadChat(p.slug,true)},enabled=!vm.chatLoading){Text("Загрузить более ранние")}}
  }
  HorizontalDivider()
  Row(Modifier.fillMaxWidth().padding(10.dp),verticalAlignment=Alignment.Bottom,horizontalArrangement=Arrangement.spacedBy(8.dp)){OutlinedTextField(text,{if(it.length<=4000)text=it},modifier=Modifier.weight(1f),placeholder={Text("Сообщение…")},maxLines=4);Button(onClick={vm.sendChat(p.slug,text){text=""}},enabled=text.isNotBlank()&&!vm.loading){Text("Отправить")}}
 }
}
@Composable private fun ProfileScreen(w:Workspace,vm:AppViewModel){
 val context=LocalContext.current;var edit by remember{mutableStateOf(false)};var confirmLogout by remember{mutableStateOf(false)}
 val permission=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()){granted->vm.updateNotices(granted)}
 ScrollPage{
  Section("Профиль","Настройки приложения")
  if(w.me!=null){Block{
   Row(verticalAlignment=Alignment.CenterVertically){Box(Modifier.size(62.dp).background(MaterialTheme.colorScheme.primaryContainer,CircleShape),contentAlignment=Alignment.Center){Text(w.me.name.take(2).uppercase(),fontSize=24.sp,fontWeight=FontWeight.Black,color=MaterialTheme.colorScheme.onPrimaryContainer)};Spacer(Modifier.width(12.dp));Column{Text(w.me.name,fontWeight=FontWeight.Bold,style=MaterialTheme.typography.titleLarge);Pill(w.me.label(),true);Text(w.email,style=MaterialTheme.typography.bodySmall)}}
   Text(w.profile?.bio?.ifBlank{"О себе ещё ничего не добавлено."}?:"О себе ещё нет информации.")
   OutlinedButton(onClick={edit=true}){Text("Редактировать профиль")}
  }}else Block{Text("Гостевой режим",fontWeight=FontWeight.Bold);Text("Рабочие задачи и чаты доступны после входа.");Button(onClick=vm::closeGuest){Text("Войти в кабинет")}}
  Block{Row(verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text("Тёмная тема",fontWeight=FontWeight.Bold);Text("Внешний вид приложения",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)};Switch(vm.dark,vm::updateTheme)}}
  if(w.me!=null)Block{Row(verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text("Уведомления",fontWeight=FontWeight.Bold);Text("Проверка новых сообщений примерно каждые 15 минут, зависит от Android.",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)};Switch(vm.notices,{value->if(value&&Build.VERSION.SDK_INT>=33&&ContextCompat.checkSelfPermission(context,Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)permission.launch(Manifest.permission.POST_NOTIFICATIONS)else vm.updateNotices(value)})}}
  Block{Text("NODEFORA Mobile 1.0.0",fontWeight=FontWeight.Bold);Text("Нативное приложение команды NODEFORA. Данные синхронизируются с рабочим сайтом.");TextButton(onClick={context.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("https://nodefora.pages.dev/")))}){Text("Официальный сайт")}}
  if(w.me!=null)OutlinedButton(onClick={confirmLogout=true},modifier=Modifier.fillMaxWidth()){Text("Выйти из аккаунта",color=MaterialTheme.colorScheme.error)}
 }
 if(edit){var name by remember{mutableStateOf(w.profile?.name?:w.me?.name.orEmpty())};var bio by remember{mutableStateOf(w.profile?.bio.orEmpty())}
  Editor("Профиль",vm.loading,{edit=false},{vm.saveProfile(name,bio){edit=false}},name.isNotBlank()){
   Field("Имя",name,{name=it},100);Field("О себе",bio,{bio=it},4000,true)
  }
 }
 if(confirmLogout)AlertDialog(onDismissRequest={confirmLogout=false},title={Text("Выйти?")},text={Text("Завершить сеанс на этом устройстве. Другие устройства останутся активными.")},confirmButton={TextButton(onClick={confirmLogout=false;vm.logout()}){Text("Выйти")}},dismissButton={TextButton(onClick={confirmLogout=false}){Text("Отмена")}})
}
@Composable private fun Editor(title:String,busy:Boolean,close:()->Unit,save:()->Unit,valid:Boolean=true,content:@Composable ColumnScope.()->Unit){
 AlertDialog(onDismissRequest={if(!busy)close()},title={Text(title)},text={Column(Modifier.fillMaxWidth().heightIn(max=520.dp).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(10.dp),content=content)},confirmButton={Button(onClick=save,enabled=!busy&&valid){Text(if(busy)"Сохраняем…" else "Сохранить")}},dismissButton={TextButton(onClick=close,enabled=!busy){Text("Отмена")}})
}
@Composable private fun Field(label:String,value:String,change:(String)->Unit,max:Int,multi:Boolean=false){OutlinedTextField(value,{if(it.length<=max)change(it)},label={Text(label)},modifier=Modifier.fillMaxWidth(),singleLine=!multi,minLines=if(multi)3 else 1,maxLines=if(multi)8 else 1)}
@Composable private fun Picker(label:String,selected:String,options:List<Pair<String,String>>,onSelected:(String)->Unit){
 var open by remember{mutableStateOf(false)}
 Column{Text(label,style=MaterialTheme.typography.labelMedium);Box{OutlinedButton(onClick={open=true},modifier=Modifier.fillMaxWidth()){Text(options.firstOrNull{it.first==selected}?.second?:selected,Modifier.weight(1f));Icon(Icons.Default.ArrowDropDown,null)}
 DropdownMenu(expanded=open,onDismissRequest={open=false}){options.forEach{(id,title)->DropdownMenuItem(text={Text(title)},onClick={onSelected(id);open=false})}}}}
}
@Composable private fun PatchEditor(p:Project,n:Patch?,vm:AppViewModel,close:()->Unit){
 var version by remember{mutableStateOf(n?.version.orEmpty())};var title by remember{mutableStateOf(n?.title.orEmpty())};var body by remember{mutableStateOf(n?.body.orEmpty())};var date by remember{mutableStateOf(n?.date?:LocalDate.now(ZoneId.of("Asia/Almaty")).toString())}
 Editor(if(n==null)"Опубликовать патчнот" else "Изменить патчнот",vm.loading,close,{vm.addPatch(p.slug,version,title,body,date,n?.id,close)},version.isNotBlank()&&title.isNotBlank()&&body.isNotBlank()&&runCatching{LocalDate.parse(date)}.isSuccess){
  Text("Проект: "+p.name);Text("Патчнот будет виден на сайте, если проект публичный.",style=MaterialTheme.typography.bodySmall)
  Field("Версия",version,{version=it},40);Field("Заголовок",title,{title=it},160);Field("Изменения",body,{body=it},12000,true);Field("Дата (ГГГГ-ММ-ДД)",date,{date=it},10)
 }
}
@Composable private fun StatusEditor(p:Project,s:ProjectState?,vm:AppViewModel,close:()->Unit){
 var version by remember{mutableStateOf(s?.version.orEmpty())};var stage by remember{mutableStateOf(s?.stage.orEmpty())}
 Editor("Версия проекта",vm.loading,close,{vm.projectStatus(p.slug,version,stage,close)},version.isNotBlank()&&stage.isNotBlank()){
  Text(p.name);Field("Версия",version,{version=it},40);Field("Статус",stage,{stage=it},160)
 }
}
@Composable private fun TaskEditor(w:Workspace,p:Project?,vm:AppViewModel,close:()->Unit){
 var project by remember{mutableStateOf(p?.slug?:w.projects.firstOrNull()?.slug.orEmpty())};var title by remember{mutableStateOf("")};var desc by remember{mutableStateOf("")};var assignee by remember{mutableStateOf(w.me?.id.orEmpty())}
 Editor("Новая задача",vm.loading,close,{vm.addTask(project,title,desc,assignee.ifBlank{null},close)},title.isNotBlank()&&project.isNotBlank()){
  if(p==null)Picker("Проект",project,w.projects.map{it.slug to it.name},{project=it})else Text(p.name)
  Field("Название",title,{title=it},200);Field("Описание",desc,{desc=it},4000,true);Picker("Исполнитель",assignee,listOf("" to "Не назначен")+w.people.filter{it.active}.map{it.id to it.name},{assignee=it})
 }
}
@Composable private fun TaskDetails(w:Workspace,t:Task,vm:AppViewModel,close:()->Unit){
 var status by remember(t.id,t.status){mutableStateOf(t.status)};var comment by remember(t.id){mutableStateOf("")}
 Editor("Задача",vm.loading,close,{vm.updateTask(t.id,status,close)},status in TASK_STATUSES){
  Text(t.title,style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold);Text(t.description.ifBlank{"Нет описания"});Text("Исполнитель: "+w.memberName(t.assignee))
  Picker("Статус",status,TASK_STATUSES.entries.map{it.key to it.value},{status=it})
  HorizontalDivider();Text("Комментарии",fontWeight=FontWeight.Bold)
  if(vm.taskComments.isEmpty())Text("Нет комментариев",style=MaterialTheme.typography.bodySmall)
  vm.taskComments.forEach{c->Text(w.memberName(c.author)+" · "+c.at.take(10),color=MaterialTheme.colorScheme.primary,style=MaterialTheme.typography.labelSmall);Text(c.body)}
  Field("Комментарий",comment,{comment=it},4000,true)
  OutlinedButton(onClick={vm.addComment(t.id,comment){comment=""}},enabled=comment.isNotBlank()&&!vm.loading){Text("Добавить комментарий")}
 }
}
