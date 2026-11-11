import { Component, OnInit } from '@angular/core';
import { SubsidiosService } from '../../../core/services/subsidios.service';
import { PadronService } from '../../../core/services/padron.service';
import { Empresa } from '../../../core/models/persona.model';
import { ToastService } from '../../../shared/services/toast.service';
@Component({ standalone:false, selector:'app-subsidios', templateUrl:'./subsidios.page.html', styleUrls:['./subsidios.page.scss'] })
export class SubsidiosPage implements OnInit {
  vista:'formularios'|'lotes'|'reconocimientos'='formularios'; formularios:any[]=[]; lotes:any[]=[]; reconocimientos:any[]=[]; empresas:Empresa[]=[]; cargando=false;
  serie='A'; desde:number|null=null; hasta:number|null=null; empresaId:number|string=''; causal='DESVINCULACION'; fecha=new Date().toISOString().slice(0,10);
  constructor(private api:SubsidiosService, private padron:PadronService, private toast:ToastService) {}
  ngOnInit():void { this.padron.listarEmpresas().subscribe({next:r=>this.empresas=r}); this.cargar(); }
  cargar():void { this.cargando=true; const consulta=this.vista==='formularios'?this.api.formularios():this.vista==='lotes'?this.api.lotes():this.api.reconocimientos(); consulta.subscribe({next:r=>{ if(this.vista==='formularios')this.formularios=r; else if(this.vista==='lotes')this.lotes=r; else this.reconocimientos=r; this.cargando=false;},error:()=>{this.cargando=false;this.toast.error('No se pudo cargar la información');}}); }
  cambiar(v:any):void { this.vista=v; this.cargar(); }
  cargarRango():void { if(!this.desde||!this.hasta){this.toast.error('Indique el rango de formularios');return;} this.api.cargarFormularios(this.serie,this.desde,this.hasta).subscribe({next:r=>{this.toast.exito(`Se cargaron ${r.creados} formularios`);this.cargar();},error:e=>this.toast.error(e?.error?.error?.message??'No se pudo cargar el rango')}); }
  nuevoLote():void { if(!this.empresaId){this.toast.error('Seleccione una empresa');return;} this.api.crearLote({empresaId:Number(this.empresaId),causalPorDefecto:this.causal,fechaPorDefecto:this.fecha}).subscribe({next:()=>{this.toast.exito('Lote creado en borrador');this.cargar();},error:e=>this.toast.error(e?.error?.error?.message??'No se pudo crear el lote')}); }
}
