using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TransparencyServer.Data;
using TransparencyServer.Models;
using System.IO;
using System.Threading.Tasks;
using System;
using Microsoft.Data.SqlClient;
using System.Data; // Necesario para manejar la conexión manualmente

namespace TransparencyServer.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class RegistroOngController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly IWebHostEnvironment _env;

        public RegistroOngController(ApplicationDbContext context, IWebHostEnvironment env)
        {
            _context = context;
            _env = env;
        }

        [HttpPost]
        public async Task<IActionResult> Registrar([FromForm] RegistroOngRequest request)
        {
            try
            {
                // -----------------------------------------------------------
                // 1. GESTIÓN DE CARPETAS Y ARCHIVOS
                // -----------------------------------------------------------
                string? rutaLogoDb = null;
                string? rutaComprobanteDb = null;
                
                // Definir rutas
                string webRootPath = _env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
                string carpetaLogos = Path.Combine(webRootPath, "logos_ong");
                string carpetaDocs = Path.Combine(webRootPath, "comprobantes_ong");

                // Crear carpetas si no existen
                if (!Directory.Exists(carpetaLogos)) Directory.CreateDirectory(carpetaLogos);
                if (!Directory.Exists(carpetaDocs)) Directory.CreateDirectory(carpetaDocs);
                
                // Guardar Logo
                if (request.fileLogo != null)
                {
                    string fileName = Guid.NewGuid().ToString() + Path.GetExtension(request.fileLogo.FileName);
                    string filePath = Path.Combine(carpetaLogos, fileName);
                    using (var stream = new FileStream(filePath, FileMode.Create)) 
                    { 
                        await request.fileLogo.CopyToAsync(stream); 
                    }
                    rutaLogoDb = "logos_ong/" + fileName; 
                }

                // Guardar Comprobante
                if (request.fileComprobante != null)
                {
                    string fileName = Guid.NewGuid().ToString() + Path.GetExtension(request.fileComprobante.FileName);
                    string filePath = Path.Combine(carpetaDocs, fileName);
                    using (var stream = new FileStream(filePath, FileMode.Create)) 
                    { 
                        await request.fileComprobante.CopyToAsync(stream); 
                    }
                    rutaComprobanteDb = "comprobantes_ong/" + fileName;
                }

                // -----------------------------------------------------------
                // 2. LÓGICA DE SECTOR (EXISTENTE VS NUEVO)
                // -----------------------------------------------------------
                int sectorIdFinal = 1; // Valor por defecto por seguridad

                // Intentamos convertir lo que llegó a número
                bool esNumero = int.TryParse(request.oSector, out int idParseado);

                if (esNumero)
                {
                    // CASO A: El usuario eligió uno de la lista (ej: "4")
                    sectorIdFinal = idParseado;
                }
                else if (!string.IsNullOrEmpty(request.oSector))
                {
                    // CASO B: El usuario escribió texto (ej: "Inclusión Digital")
                    // Insertamos en la tabla 'Tipos_ONG' y obtenemos el nuevo ID
                    
                    var connection = _context.Database.GetDbConnection();
                    if (connection.State != ConnectionState.Open) await connection.OpenAsync();

                    using (var command = connection.CreateCommand())
                    {
                        // 🟢 CORRECCIÓN APLICADA AQUÍ:
                        // Tabla: Tipos_ONG
                        // Columna: NombreTipoONG
                        command.CommandText = "INSERT INTO Tipos_ONG (NombreTipoONG) VALUES (@nombreNuevo); SELECT SCOPE_IDENTITY();";
                        
                        var param = command.CreateParameter();
                        param.ParameterName = "@nombreNuevo";
                        param.Value = request.oSector;
                        command.Parameters.Add(param);

                        // Ejecutamos y obtenemos el ID nuevo
                        var result = await command.ExecuteScalarAsync();
                        if (result != null)
                        {
                            sectorIdFinal = Convert.ToInt32(result);
                        }
                    }
                }

                // -----------------------------------------------------------
                // 3. PREPARAR PARÁMETROS PARA STORED PROCEDURE
                // -----------------------------------------------------------
                string apellidoP = request.uApellidoPaterno ?? "";
                string apellidoM = request.uApellidoMaterno ?? "";
                bool esNueva = request.modo == "nueva";

                var query = @"EXEC sp_Registrar_Usuario_Y_ONG_Completo 
                                @NombreUser, @ApellidoP, @ApellidoM, @CorreoUser, @PassUser,
                                @EsNuevaONG, @ONGID_Existente,
                                @NombreONG, @DescripcionONG, @TipoONGID, @PaisID, @RFC, 
                                @RutaComprobante, @PlataformaWeb, @LogoPath,
                                @NombreContacto, @CorreoContacto, @TelContacto";

                var parametros = new[]
                {
                    // Datos Usuario
                    new SqlParameter("@NombreUser", request.uNombre ?? ""),
                    new SqlParameter("@ApellidoP", apellidoP),
                    new SqlParameter("@ApellidoM", apellidoM),
                    new SqlParameter("@CorreoUser", request.uCorreo ?? ""),
                    new SqlParameter("@PassUser", request.uPass ?? ""),
                    
                    // Lógica Modo
                    new SqlParameter("@EsNuevaONG", esNueva),
                    new SqlParameter("@ONGID_Existente", (object?)request.ongId ?? DBNull.Value),

                    // Datos ONG
                    new SqlParameter("@NombreONG", (object?)request.oNombre ?? DBNull.Value),
                    new SqlParameter("@DescripcionONG", (object?)request.oDesc ?? DBNull.Value),
                    
                    // *** AQUÍ USAMOS EL ID FINAL DEL SECTOR (Sea viejo o nuevo) ***
                    new SqlParameter("@TipoONGID", sectorIdFinal), 

                    new SqlParameter("@PaisID", (object?)request.oPais ?? 1),       
                    new SqlParameter("@RFC", (object?)request.oRFC ?? DBNull.Value),
                    new SqlParameter("@RutaComprobante", (object?)rutaComprobanteDb ?? DBNull.Value),
                    new SqlParameter("@PlataformaWeb", (object?)request.oWeb ?? DBNull.Value),
                    new SqlParameter("@LogoPath", (object?)rutaLogoDb ?? DBNull.Value), 
                    
                    // Contacto
                    new SqlParameter("@NombreContacto", (object?)request.cNombre ?? DBNull.Value),
                    new SqlParameter("@CorreoContacto", (object?)request.cCorreo ?? DBNull.Value),
                    new SqlParameter("@TelContacto", (object?)request.cTel ?? DBNull.Value)
                };

                // -----------------------------------------------------------
                // 4. EJECUTAR EN BASE DE DATOS
                // -----------------------------------------------------------
                var resultado = await _context.SpRegistroResponses
                                            .FromSqlRaw(query, parametros)
                                            .ToListAsync();

                var respuesta = resultado.FirstOrDefault();

                if (respuesta != null && respuesta.Resultado == 1)
                {
                    return Ok(new { success = true, message = respuesta.Mensaje });
                }
                else
                {
                    return BadRequest(new { success = false, message = respuesta?.Mensaje ?? "Error al registrar en BD" });
                }
            }
            catch (Exception ex)
            {
                // Mostramos el error en la consola ROJA para que lo veas si falla algo más
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("\nERROR INTERNO: " + ex.ToString() + "\n");
                Console.ResetColor();

                return StatusCode(500, new { success = false, message = "Error interno: " + ex.Message });
            }
        }
    }
}